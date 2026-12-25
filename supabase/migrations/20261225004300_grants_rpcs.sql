-- Grants, signup provisioning, and atomic server-side financial RPCs (sandbox only)

begin;

-- =========================
-- GRANTS (RLS still governs row visibility)
-- =========================
grant usage on schema public to anon, authenticated, service_role;
grant select on public.credit_products, public.payment_providers, public.telecom_providers,
  public.system_settings, public.user_roles to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
revoke all on function public.post_ledger_journal(jsonb) from public, anon;
revoke all on function public.transition_loan_status(uuid, loan_status, text) from public, anon;
revoke all on function public.assert_journal_balanced(uuid) from public, anon;

-- Internal ledger writer: no direct client execute, called only by authorized definer RPCs.
create or replace function public._insert_balanced_journal(p_payload jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_key text := p_payload->>'idempotency_key';
  v_desc text := p_payload->>'description';
  v_source_type text := p_payload->>'source_type';
  v_source_id uuid := nullif(p_payload->>'source_id','')::uuid;
  v_lines jsonb := p_payload->'lines';
  v_journal_id uuid;
  v_line jsonb;
  v_account_id uuid;
  v_debit integer;
  v_credit integer;
  v_total_debit bigint := 0;
  v_total_credit bigint := 0;
begin
  if v_key is null or length(v_key) < 8 then raise exception 'Cle d''idempotence invalide'; end if;
  select id into v_journal_id from public.ledger_journals where idempotency_key = v_key;
  if v_journal_id is not null then return v_journal_id; end if;
  if v_lines is null or jsonb_array_length(v_lines) < 2 then
    raise exception 'Journal invalide: au moins 2 lignes requises';
  end if;

  for v_line in select * from jsonb_array_elements(v_lines) loop
    v_debit := coalesce((v_line->>'debit')::integer, 0);
    v_credit := coalesce((v_line->>'credit')::integer, 0);
    if v_debit < 0 or v_credit < 0 or not ((v_debit = 0 and v_credit > 0) or (v_credit = 0 and v_debit > 0)) then
      raise exception 'Ligne de journal invalide';
    end if;
    if v_debit + v_credit <= 0 then raise exception 'Ligne de journal vide'; end if;
    select id into v_account_id from public.ledger_accounts where code = v_line->>'account' and is_active = true;
    if v_account_id is null then raise exception 'Compte comptable inconnu ou inactif: %', v_line->>'account'; end if;
    v_total_debit := v_total_debit + v_debit;
    v_total_credit := v_total_credit + v_credit;
  end loop;

  if v_total_debit <> v_total_credit or v_total_debit <= 0 then
    raise exception 'Journal non equilibre: debit=%, credit=%', v_total_debit, v_total_credit;
  end if;

  insert into public.ledger_journals (description, source_type, source_id, idempotency_key, posted_by)
  values (v_desc, v_source_type, v_source_id, v_key, auth.uid())
  returning id into v_journal_id;

  for v_line in select * from jsonb_array_elements(v_lines) loop
    select id into v_account_id from public.ledger_accounts where code = v_line->>'account';
    insert into public.ledger_entries (journal_id, account_id, debit, credit, memo)
    values (v_journal_id, v_account_id, coalesce((v_line->>'debit')::integer,0),
      coalesce((v_line->>'credit')::integer,0), v_line->>'memo');
  end loop;

  perform public.assert_journal_balanced(v_journal_id);
  return v_journal_id;
end;
$$;

revoke all on function public._insert_balanced_journal(jsonb) from public, anon, authenticated;

-- =========================
-- PERMISSION HELPER
-- =========================
create or replace function public.has_permission(p_user_id uuid, p_code text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.user_role_assignments ura
    join public.role_permissions rp on rp.role_id = ura.role_id
    join public.permissions p on p.id = rp.permission_id
    where ura.user_id = p_user_id and p.code = p_code
  );
$$;

-- =========================
-- AUTO PROVISIONING ON SIGNUP
-- =========================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_client_role uuid;
begin
  insert into public.profiles (id, full_name, email, phone, language)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    new.email,
    new.raw_user_meta_data->>'phone',
    coalesce(new.raw_user_meta_data->>'language', 'fr')
  )
  on conflict (id) do nothing;

  select id into v_client_role from public.user_roles where name = 'client';
  if v_client_role is not null then
    insert into public.user_role_assignments (user_id, role_id)
    values (new.id, v_client_role)
    on conflict do nothing;
  end if;

  insert into public.credit_limits (user_id, level, max_amount, available_amount)
  values (new.id, 1, 500, 500)
  on conflict (user_id, currency) do nothing;

  insert into public.wallets (user_id, currency, available_balance, pending_balance, borrowed_balance, repaid_balance)
  values (new.id, 'HTG', 0, 0, 0, 0)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =========================
-- SERVER-SIDE EXPLAINABLE SCORING
-- =========================
create or replace function public.compute_credit_score(p_user_id uuid, p_amount integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_kyc kyc_status;
  v_limit public.credit_limits%rowtype;
  v_account_age integer;
  v_prev_loans integer;
  v_repaid integer;
  v_late integer;
  v_defaults integer;
  v_outstanding integer;
  v_recent_apps integer;
  v_fraud integer;
  v_income integer;
  v_score integer := 60;
  v_reasons jsonb := '[]'::jsonb;
  v_decision text := 'APPROVE';
  v_level integer := 1;
  v_risk text := 'low';
begin
  select status into v_kyc from public.identity_verifications where user_id = p_user_id order by created_at desc limit 1;
  select * into v_limit from public.credit_limits where user_id = p_user_id limit 1;
  select greatest(0, floor(extract(epoch from (now() - min(created_at))) / 86400))::integer
    into v_account_age from public.profiles where id = p_user_id;
  select count(*)::int, coalesce(sum(case when status = 'REPAID' then 1 else 0 end),0)::int,
         coalesce(sum(case when status in ('OVERDUE','DEFAULTED') then 1 else 0 end),0)::int,
         coalesce(sum(case when status = 'DEFAULTED' then 1 else 0 end),0)::int,
         coalesce(sum(outstanding_amount),0)::int
    into v_prev_loans, v_repaid, v_late, v_defaults, v_outstanding
    from public.loans where user_id = p_user_id;
  select count(*)::int into v_recent_apps from public.credit_applications
    where user_id = p_user_id and created_at >= now() - interval '30 days';
  select count(*)::int into v_fraud from public.risk_events
    where user_id = p_user_id and severity in ('high','critical') and resolved_at is null;
  v_income := 0; -- optional declared income can be added via a dedicated KYC/income table after legal review

  if v_kyc is distinct from 'approved' then
    v_decision := 'REJECT';
    v_risk := 'high';
    v_reasons := v_reasons || '"Identité non vérifiée (KYC requis)."';
  end if;
  if v_account_age < 7 then
    v_score := v_score - 20;
    v_reasons := v_reasons || '"Compte trop récent."';
  end if;
  if v_limit.id is null or p_amount > v_limit.max_amount then
    v_decision := 'REJECT';
    v_risk := 'high';
    v_reasons := v_reasons || '"Montant demandé dépasse la limite du niveau."';
  end if;
  if v_outstanding > 0 then
    v_score := v_score - 15;
    v_reasons := v_reasons || '"Encours actuel élevé."';
  end if;
  if v_late > 0 then v_score := v_score - 12 * least(v_late, 3); end if;
  if v_defaults > 0 then
    v_score := v_score - 30 * least(v_defaults, 2);
    v_risk := 'critical';
  end if;
  if v_recent_apps > 3 then
    v_score := v_score - 15;
    v_reasons := v_reasons || '"Trop de demandes récentes (30 jours)."';
  end if;
  if v_fraud > 0 then
    v_decision := 'REJECT';
    v_risk := 'critical';
    v_reasons := v_reasons || '"Signal(s) de fraude détecté(s) — révision requise."';
  end if;
  if v_income > 0 and p_amount > v_income then
    v_score := v_score - 25;
    v_reasons := v_reasons || '"Capacité de remboursement insuffisante."';
  end if;
  if v_repaid > 0 then v_score := v_score + 10; end if;

  v_score := greatest(0, least(100, v_score));
  if v_defaults > 0 or v_score < 35 then v_decision := 'REJECT'; end if;
  if v_reasons = '[]'::jsonb then
    v_reasons := v_reasons || '"Profil cohérent avec les règles de crédit configurées."';
  end if;
  if v_limit.level is not null then v_level := v_limit.level; end if;

  return jsonb_build_object(
    'score', v_score,
    'level', v_level,
    'risk_level', v_risk,
    'recommended_decision', v_decision,
    'reasons', v_reasons,
    'factors', jsonb_build_object(
      'kyc_status', coalesce(v_kyc::text,'none'),
      'account_age_days', coalesce(v_account_age,0),
      'previous_loans', coalesce(v_prev_loans,0),
      'repaid_loans', coalesce(v_repaid,0),
      'late_payments', coalesce(v_late,0),
      'defaults', coalesce(v_defaults,0),
      'current_outstanding', coalesce(v_outstanding,0),
      'recent_applications_30d', coalesce(v_recent_apps,0),
      'fraud_signals', coalesce(v_fraud,0),
      'level_max_amount', coalesce(v_limit.max_amount,0)
    )
  );
end;
$$;

-- =========================
-- SUBMIT APPLICATION (idempotent, server-side scoring)
-- =========================
create or replace function public.submit_credit_application(
  p_product_code text,
  p_amount integer,
  p_term_days integer,
  p_purpose text,
  p_idempotency_key text
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_product public.credit_products%rowtype;
  v_existing public.credit_applications%rowtype;
  v_app public.credit_applications%rowtype;
  v_score jsonb;
  v_fee integer;
  v_total integer;
  v_status application_status;
  v_reason text;
begin
  if v_user is null then raise exception 'Authentification requise'; end if;
  if not public.has_permission(v_user, 'loans.apply') then raise exception 'Permission insuffisante: loans.apply'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then raise exception 'Cle d''idempotence invalide'; end if;

  select * into v_existing from public.credit_applications
    where user_id = v_user and metadata->>'idempotency_key' = p_idempotency_key limit 1;
  if found then
    return jsonb_build_object('idempotent', true, 'application_id', v_existing.id,
      'status', v_existing.status, 'fee_amount', v_existing.fee_amount,
      'total_repayable', v_existing.total_repayable);
  end if;

  select * into v_product from public.credit_products where code = p_product_code and is_active = true;
  if not found then raise exception 'Produit indisponible'; end if;
  if p_amount is null or p_amount < v_product.min_amount or p_amount > v_product.max_amount then
    raise exception 'Montant hors limites (% - % HTG)', v_product.min_amount, v_product.max_amount;
  end if;
  if p_term_days is null or p_term_days < v_product.min_term_days or p_term_days > v_product.max_term_days then
    raise exception 'Durée invalide';
  end if;

  v_score := public.compute_credit_score(v_user, p_amount);
  if v_product.fee_type = 'percent' then
    v_fee := round(p_amount * v_product.fee_value / 100.0)::integer;
  else
    v_fee := v_product.fee_value;
  end if;
  v_total := p_amount + v_fee;

  if v_score->>'recommended_decision' = 'REJECT' then
    v_status := 'rejected';
    v_reason := 'Refus automatique (règles de risque): ' || (v_score->>'reasons');
    insert into public.risk_events (user_id, event_type, severity, message, details)
    values (v_user, 'application_auto_reject', (v_score->>'risk_level')::risk_level,
      'Demande refusée par les règles explicables', v_score);
  else
    v_status := 'submitted';
  end if;

  insert into public.credit_applications
    (user_id, product_id, amount, term_days, purpose, status, fee_amount, total_repayable,
     eligibility, decision_reason, submitted_at, metadata)
  values
    (v_user, v_product.id, p_amount, p_term_days, p_purpose, v_status, v_fee, v_total,
     v_score, v_reason, now(), jsonb_build_object('idempotency_key', p_idempotency_key, 'sandbox', true))
  returning * into v_app;

  insert into public.credit_scores (user_id, score, level, risk_level, recommended_decision, reasons, factors)
  values (v_user, (v_score->>'score')::integer, (v_score->>'level')::integer,
    (v_score->>'risk_level')::risk_level, v_score->>'recommended_decision',
    v_score->'reasons', v_score->'factors');

  insert into public.notifications (user_id, channel, title, body, status, event_type, related_id)
  values (v_user, 'in_app', 'Demande enregistrée',
    case when v_status = 'rejected' then 'Votre demande a été refusée selon les règles de risque. Un agent peut la réexaminer.'
         else 'Votre demande est en attente d''analyse par un agent.' end,
    'sent', 'application_submitted', v_app.id);

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, new_values)
  values (v_user, 'credit_application.submit', 'credit_applications', v_app.id,
    jsonb_build_object('amount', p_amount, 'product', p_product_code, 'status', v_status, 'score', v_score->>'score'));

  return jsonb_build_object('idempotent', false, 'application_id', v_app.id,
    'status', v_app.status, 'fee_amount', v_app.fee_amount,
    'total_repayable', v_app.total_repayable, 'score', v_score);
end;
$$;

-- =========================
-- HUMAN DECISION ON APPLICATION (creates loan on approval)
-- =========================
create or replace function public.review_credit_application(
  p_application_id uuid,
  p_decision text,
  p_reason text
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_app public.credit_applications%rowtype;
  v_loan public.loans%rowtype;
  v_status application_status;
begin
  if v_actor is null or not public.has_permission(v_actor, 'loans.approve') then
    raise exception 'Permission insuffisante: loans.approve';
  end if;
  if p_decision not in ('APPROVE','REJECT') then raise exception 'Décision invalide'; end if;
  if p_reason is null or length(p_reason) < 5 then raise exception 'Motif requis (>=5 caracteres)'; end if;

  select * into v_app from public.credit_applications where id = p_application_id for update;
  if not found then raise exception 'Demande introuvable'; end if;
  if v_app.status not in ('submitted','under_review') then raise exception 'Demande déjà traitée'; end if;

  v_status := case when p_decision = 'APPROVE' then 'approved'::application_status else 'rejected'::application_status end;
  update public.credit_applications
  set status = v_status, decision_reason = p_reason, reviewed_by = v_actor, reviewed_at = now(), updated_at = now()
  where id = p_application_id;

  if p_decision = 'APPROVE' then
    insert into public.loans
      (application_id, user_id, product_id, principal_amount, fee_amount, total_due,
       outstanding_amount, term_days, status, due_date)
    values
      (v_app.id, v_app.user_id, v_app.product_id, v_app.amount, v_app.fee_amount,
       v_app.total_repayable, v_app.total_repayable, v_app.term_days, 'APPROVED',
       current_date + v_app.term_days)
    returning * into v_loan;

    insert into public.loan_schedules (loan_id, installment_no, due_date, principal_due, fee_due, total_due)
    values (v_loan.id, 1, v_loan.due_date, v_loan.principal_amount, v_loan.fee_amount, v_loan.total_due);
  end if;

  insert into public.notifications (user_id, channel, title, body, status, event_type, related_id)
  values (v_app.user_id, 'in_app',
    case when p_decision = 'APPROVE' then 'Crédit approuvé — acceptation requise' else 'Demande refusée' end,
    case when p_decision = 'APPROVE' then 'Un agent a approuvé votre demande. Consultez les conditions et acceptez-les explicitement.' else p_reason end,
    'sent', 'application_reviewed', v_app.id);

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (v_actor, 'credit_application.review', 'credit_applications', v_app.id,
    jsonb_build_object('status', v_app.status), jsonb_build_object('status', v_status, 'reason', p_reason, 'loan_id', v_loan.id));

  return jsonb_build_object('application_id', v_app.id, 'status', v_status, 'loan_id', v_loan.id);
end;
$$;

-- =========================
-- EXPLICIT CLIENT ACCEPTANCE
-- =========================
create or replace function public.client_accept_loan(p_loan_id uuid, p_accepted boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_loan public.loans%rowtype;
begin
  if v_user is null then raise exception 'Authentification requise'; end if;
  if p_accepted is not true then raise exception 'Acceptation explicite requise'; end if;
  select * into v_loan from public.loans where id = p_loan_id and user_id = v_user for update;
  if not found then raise exception 'Prêt introuvable'; end if;
  if v_loan.status <> 'APPROVED' then raise exception 'Statut incompatible avec l''acceptation'; end if;

  update public.loans set status = 'ACCEPTED', accepted_at = now(), updated_at = now() where id = p_loan_id;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (v_user, 'loan.accept_terms', 'loans', p_loan_id, jsonb_build_object('status','APPROVED'), jsonb_build_object('status','ACCEPTED'));
  return jsonb_build_object('loan_id', p_loan_id, 'status', 'ACCEPTED');
end;
$$;

-- =========================
-- SANDBOX DISBURSEMENT (balanced ledger journal, idempotent)
-- =========================
create or replace function public.sandbox_disburse_loan(p_loan_id uuid, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_loan public.loans%rowtype;
  v_existing public.disbursements%rowtype;
  v_provider_id uuid;
  v_disb_id uuid;
  v_journal_id uuid;
  v_flags jsonb;
begin
  if v_actor is null or not public.has_permission(v_actor, 'loans.disburse') then
    raise exception 'Permission insuffisante: loans.disburse';
  end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then raise exception 'Cle d''idempotence invalide'; end if;

  select * into v_existing from public.disbursements where idempotency_key = p_idempotency_key limit 1;
  if found then
    return jsonb_build_object('idempotent', true, 'disbursement_id', v_existing.id,
      'status', v_existing.status, 'sandbox', true);
  end if;

  select * into v_loan from public.loans where id = p_loan_id for update;
  if not found then raise exception 'Prêt introuvable'; end if;
  if v_loan.status not in ('ACCEPTED','DISBURSEMENT_PENDING') then
    raise exception 'Prêt non décaissable dans cet état';
  end if;

  select value into v_flags from public.system_settings where key = 'feature_flags';
  if (v_flags->>'disbursements_real')::boolean is distinct from false then
    raise exception 'Décaissement réel non autorisé';
  end if;
  select id into v_provider_id from public.payment_providers where code = 'sandbox' and is_sandbox = true;

  insert into public.disbursements
    (loan_id, user_id, provider_id, amount, status, reference, external_reference,
     idempotency_key, initiated_by, processed_at, metadata)
  values
    (v_loan.id, v_loan.user_id, v_provider_id, v_loan.principal_amount, 'succeeded',
     'DISB-SANDBOX-' || substr(replace(gen_random_uuid()::text,'-',''),1,12),
     'SANDBOX-SIMULATED', p_idempotency_key, v_actor, now(),
     jsonb_build_object('sandbox', true, 'real_funds', false, 'fee_amount', v_loan.fee_amount))
  returning id into v_disb_id;

  v_journal_id := public._insert_balanced_journal(jsonb_build_object(
    'idempotency_key', 'disburse:' || p_idempotency_key,
    'description', 'Décaissement sandbox prêt ' || v_loan.id,
    'source_type', 'disbursement',
    'source_id', v_disb_id,
    'lines', jsonb_build_array(
      jsonb_build_object('account','1100','debit',v_loan.principal_amount,'credit',0),
      jsonb_build_object('account','1101','debit',v_loan.fee_amount,'credit',0),
      jsonb_build_object('account','1000','debit',0,'credit',v_loan.principal_amount),
      jsonb_build_object('account','4000','debit',0,'credit',v_loan.fee_amount)
    )
  ));

  update public.loans set status = 'DISBURSED', disbursed_at = now(), updated_at = now() where id = v_loan.id;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (v_actor, 'loan.sandbox_disburse', 'loans', v_loan.id,
    jsonb_build_object('status', v_loan.status),
    jsonb_build_object('status','DISBURSED','disbursement_id',v_disb_id,'journal_id',v_journal_id,'sandbox',true));

  update public.wallets
  set borrowed_balance = borrowed_balance + v_loan.total_due, updated_at = now()
  where user_id = v_loan.user_id;

  insert into public.wallet_transactions (wallet_id, user_id, type, direction, amount, reference, related_loan_id)
  select w.id, v_loan.user_id, 'loan_disbursement', 'credit', v_loan.total_due,
    'DISB-SANDBOX-' || v_disb_id::text, v_loan.id
  from public.wallets w where w.user_id = v_loan.user_id;

  insert into public.notifications (user_id, channel, title, body, status, event_type, related_id)
  values (v_loan.user_id, 'in_app', 'Décaissement sandbox effectué',
    'Simulation uniquement : ' || v_loan.principal_amount || ' HTG (frais ' || v_loan.fee_amount || ' HTG). Aucun fonds réel.',
    'sent', 'loan_sandbox_disbursed', v_loan.id);

  return jsonb_build_object('idempotent', false, 'disbursement_id', v_disb_id,
    'journal_id', v_journal_id, 'status', 'DISBURSED', 'sandbox', true);
end;
$$;

-- =========================
-- SANDBOX REPAYMENT (reconciled simulation, balanced ledger, idempotent)
-- =========================
create or replace function public.sandbox_repay_loan(
  p_loan_id uuid,
  p_amount integer,
  p_idempotency_key text,
  p_reconciliation_reference text
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_loan public.loans%rowtype;
  v_existing public.loan_payments%rowtype;
  v_flags jsonb;
  v_applied integer;
  v_principal_part integer;
  v_fee_part integer;
  v_payment_id uuid;
  v_journal_id uuid;
  v_next_status loan_status;
  v_receipt text;
begin
  if v_actor is null then raise exception 'Authentification requise'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then raise exception 'Cle d''idempotence invalide'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Montant invalide'; end if;
  if p_reconciliation_reference is null or length(p_reconciliation_reference) < 4 then
    raise exception 'Référence de rapprochement requise';
  end if;

  select * into v_existing from public.loan_payments where idempotency_key = p_idempotency_key limit 1;
  if found then
    return jsonb_build_object('idempotent', true, 'payment_id', v_existing.id,
      'reference', v_existing.reference, 'amount', v_existing.amount,
      'status', v_existing.status, 'sandbox', true);
  end if;

  select * into v_loan from public.loans where id = p_loan_id for update;
  if not found then raise exception 'Prêt introuvable'; end if;
  if v_loan.user_id <> v_actor and not public.is_staff(v_actor) then
    raise exception 'Accès interdit à ce prêt';
  end if;
  if v_loan.status not in ('DISBURSED','ACTIVE','PARTIALLY_REPAID','OVERDUE','DEFAULTED') then
    raise exception 'Prêt non remboursable dans cet état';
  end if;
  if p_amount > v_loan.outstanding_amount then
    raise exception 'Montant supérieur au solde dû (%)', v_loan.outstanding_amount;
  end if;

  select value into v_flags from public.system_settings where key = 'feature_flags';
  if (v_flags->>'repayments_real')::boolean is distinct from false then
    raise exception 'Collecte réelle non autorisée';
  end if;

  v_applied := p_amount;
  v_principal_part := least(v_applied, greatest(0, v_loan.principal_amount - v_loan.total_paid));
  v_fee_part := v_applied - v_principal_part;
  v_next_status := case when v_loan.outstanding_amount - v_applied = 0 then 'REPAID'::loan_status else 'PARTIALLY_REPAID'::loan_status end;
  v_receipt := 'RECU-SANDBOX-' || substr(replace(gen_random_uuid()::text,'-',''),1,12);

  insert into public.loan_payments
    (loan_id, user_id, amount, status, reference, external_reference, idempotency_key,
     received_at, reconciled_at, metadata)
  values
    (v_loan.id, v_loan.user_id, v_applied, 'reconciled', v_receipt, p_reconciliation_reference,
     p_idempotency_key, now(), now(),
     jsonb_build_object('sandbox', true, 'real_funds', false, 'reconciliation_reference', p_reconciliation_reference))
  returning id into v_payment_id;

  v_journal_id := public._insert_balanced_journal(jsonb_build_object(
    'idempotency_key', 'repay:' || p_idempotency_key,
    'description', 'Remboursement sandbox ' || v_receipt,
    'source_type', 'repayment',
    'source_id', v_payment_id,
    'lines', (
      select case when v_fee_part = 0 then
        jsonb_build_array(
          jsonb_build_object('account','1000','debit',v_applied,'credit',0),
          jsonb_build_object('account','1100','debit',0,'credit',v_principal_part)
        )
      else
        jsonb_build_array(
          jsonb_build_object('account','1000','debit',v_applied,'credit',0),
          jsonb_build_object('account','1100','debit',0,'credit',v_principal_part),
          jsonb_build_object('account','1101','debit',0,'credit',v_fee_part)
        )
      end
    )
  ));

  update public.loans
  set total_paid = total_paid + v_applied,
      outstanding_amount = outstanding_amount - v_applied,
      status = v_next_status,
      closed_at = case when v_next_status = 'REPAID' then now() else closed_at end,
      updated_at = now()
  where id = v_loan.id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (v_actor, 'loan.sandbox_repay', 'loans', v_loan.id,
    jsonb_build_object('status', v_loan.status, 'outstanding_amount', v_loan.outstanding_amount),
    jsonb_build_object('status', v_next_status, 'amount', v_applied, 'payment_id', v_payment_id,
      'journal_id', v_journal_id, 'receipt', v_receipt, 'sandbox', true));

  update public.wallets
  set borrowed_balance = greatest(0, borrowed_balance - v_applied),
      repaid_balance = repaid_balance + v_applied, updated_at = now()
  where user_id = v_loan.user_id;

  insert into public.wallet_transactions (wallet_id, user_id, type, direction, amount, reference, related_loan_id, related_payment_id)
  select w.id, v_loan.user_id, 'loan_repayment', 'debit', v_applied, v_receipt, v_loan.id, v_payment_id
  from public.wallets w where w.user_id = v_loan.user_id;

  insert into public.notifications (user_id, channel, title, body, status, event_type, related_id)
  values (v_loan.user_id, 'in_app', 'Remboursement sandbox enregistré',
    'Reçu ' || v_receipt || ' — ' || v_applied || ' HTG. Simulation uniquement, aucun fonds réel.',
    'sent', 'loan_sandbox_repaid', v_loan.id);

  -- keep v_principal_part/v_fee_part used explicitly for ledger invariant
  if v_principal_part + v_fee_part <> v_applied then
    raise exception 'Répartition comptable invalide';
  end if;

  return jsonb_build_object('idempotent', false, 'payment_id', v_payment_id,
    'journal_id', v_journal_id, 'reference', v_receipt, 'amount', v_applied,
    'status', v_next_status, 'sandbox', true);
end;
$$;

commit;
