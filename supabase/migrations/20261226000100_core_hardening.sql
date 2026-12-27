-- KREDO CORE — Phase 4, étape 1 : durcissement RLS/grants, extension additive du schéma,
-- invariants du ledger et primitives partagées par les 5 modules (sandbox obligatoire).
-- Aucune donnée existante n'est supprimée ni modifiée financièrement.

begin;

-- =========================
-- 1. NOUVELLES TABLES CORE (additives)
-- =========================
create table if not exists public.core_modules (
  code text primary key,
  name_fr text not null,
  name_ht text not null,
  name_en text not null,
  description_fr text not null,
  description_ht text not null,
  description_en text not null,
  status text not null check (status in ('active','sandbox','unavailable','coming_soon')),
  route text not null,
  required_flags jsonb not null default '[]'::jsonb,
  blocked_reason_fr text,
  blocked_reason_ht text,
  blocked_reason_en text,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.fee_rules (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  module text not null check (module in ('microcredit','business','telecom','wallet','score','core')),
  operation text not null,
  fee_type text not null check (fee_type in ('flat','percent')),
  fee_value integer not null check (fee_value >= 0),
  currency text not null default 'HTG' check (currency = 'HTG'),
  is_active boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.score_levels (
  level integer primary key check (level between 1 and 5),
  min_score integer not null check (min_score between 0 and 100),
  max_score integer not null check (max_score between 0 and 100),
  max_amount_htg integer not null check (max_amount_htg > 0),
  label_fr text not null,
  label_ht text not null,
  label_en text not null,
  color text not null default 'green',
  check (min_score <= max_score)
);

create table if not exists public.score_review_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  company_id uuid,
  score_id uuid references public.credit_scores(id) on delete set null,
  reason text not null check (length(reason) >= 10),
  evidence jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','under_review','approved','rejected')),
  requested_by uuid references public.profiles(id),
  reviewed_by uuid references public.profiles(id),
  decision_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists idx_score_review_user on public.score_review_requests(user_id, created_at desc);
create index if not exists idx_score_review_status on public.score_review_requests(status);

create table if not exists public.disputes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  company_id uuid,
  entity_type text not null check (entity_type in ('loan','payment','disbursement','telecom','wallet','score','other')),
  entity_id uuid,
  reason text not null check (length(reason) >= 10),
  evidence jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open','under_review','resolved','rejected')),
  resolution text,
  resolution_amount integer check (resolution_amount is null or resolution_amount >= 0),
  reviewed_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists idx_disputes_user on public.disputes(user_id, created_at desc);
create index if not exists idx_disputes_status on public.disputes(status);

create table if not exists public.rate_limit_counters (
  scope_key text primary key,
  hits integer not null default 1 check (hits >= 0),
  window_start timestamptz not null default now()
);

-- =========================
-- 2. EXTENSIONS ADDITIVES DES TABLES EXISTANTES
-- =========================
-- Catégories Microcredit (5 perso) + Business (5) + Telecom ; ancienne valeur conservée.
do $$
begin
  if exists (select 1 from pg_constraint where conname = 'credit_products_product_type_check') then
    alter table public.credit_products drop constraint credit_products_product_type_check;
  end if;
end $$;
alter table public.credit_products
  add constraint credit_products_product_type_check
  check (product_type in ('emergency','personal','health','education','family',
                          'commercial','stock','working_capital','equipment','development','seasonal','telecom'));
alter table public.credit_products add column if not exists category text;
alter table public.credit_products add column if not exists target_segment text not null default 'personal'
  check (target_segment in ('personal','business','telecom'));
alter table public.credit_products add column if not exists min_score_level integer not null default 1
  check (min_score_level between 1 and 5);
alter table public.credit_products add column if not exists eligibility_rules jsonb not null default '{}'::jsonb;

alter table public.credit_applications add column if not exists company_id uuid;
alter table public.credit_applications add column if not exists applicant_kind text not null default 'personal'
  check (applicant_kind in ('personal','business'));
alter table public.credit_applications add column if not exists idempotency_key text;
alter table public.credit_applications add column if not exists score_id uuid references public.credit_scores(id) on delete set null;
update public.credit_applications
  set idempotency_key = metadata->>'idempotency_key'
  where idempotency_key is null and metadata ? 'idempotency_key';
create unique index if not exists idx_credit_applications_idem
  on public.credit_applications(user_id, idempotency_key) where idempotency_key is not null;
create index if not exists idx_credit_applications_company on public.credit_applications(company_id);

alter table public.loans add column if not exists company_id uuid;
alter table public.loans add column if not exists penalty_accrued integer not null default 0 check (penalty_accrued >= 0);
alter table public.loans add column if not exists closed_reason text;
create index if not exists idx_loans_company on public.loans(company_id);

alter table public.credit_scores add column if not exists model_version text not null default '1.0';
alter table public.credit_scores add column if not exists calculated_by uuid references public.profiles(id);
alter table public.credit_scores add column if not exists application_id uuid references public.credit_applications(id) on delete set null;
alter table public.credit_scores add column if not exists company_id uuid;
alter table public.credit_scores add column if not exists score_delta integer;
create index if not exists idx_credit_scores_company on public.credit_scores(company_id, calculated_at desc);

alter table public.wallets add column if not exists wallet_type text not null default 'personal_tracking'
  check (wallet_type in ('personal_tracking','business_tracking','credit_tracking'));
alter table public.wallets add column if not exists company_id uuid;
alter table public.wallets add column if not exists ledger_account_code text not null default '2100';
alter table public.wallets add column if not exists display_currency text not null default 'HTG'
  check (display_currency in ('HTG','USD'));
-- Remplacement de l'unicité globale (user_id) par une unicité par portée (1 personnel + 1 par entreprise).
do $$
begin
  if exists (select 1 from pg_constraint where conname = 'wallets_user_id_key') then
    alter table public.wallets drop constraint wallets_user_id_key;
  end if;
end $$;
create unique index if not exists wallets_user_personal_uidx on public.wallets(user_id) where company_id is null;
create unique index if not exists wallets_user_company_uidx on public.wallets(user_id, company_id) where company_id is not null;

alter table public.wallet_transactions add column if not exists journal_id uuid references public.ledger_journals(id);
alter table public.wallet_transactions add column if not exists idempotency_key text unique;
alter table public.wallet_transactions add column if not exists balance_after integer check (balance_after is null or balance_after >= 0);
alter table public.wallet_transactions add column if not exists fee_amount integer not null default 0 check (fee_amount >= 0);
alter table public.wallet_transactions add column if not exists company_id uuid;
alter table public.wallet_transactions add column if not exists scope text not null default 'personal'
  check (scope in ('personal','business'));
create index if not exists idx_wallet_transactions_journal on public.wallet_transactions(journal_id);

do $$
begin
  if exists (select 1 from pg_constraint where conname = 'telecom_transactions_product_type_check') then
    alter table public.telecom_transactions drop constraint telecom_transactions_product_type_check;
  end if;
end $$;
alter table public.telecom_transactions
  add constraint telecom_transactions_product_type_check
  check (product_type in ('airtime','data_bundle','mixed'));
alter table public.telecom_transactions add column if not exists offer_id uuid;
alter table public.telecom_transactions add column if not exists loan_id uuid references public.loans(id) on delete set null;
alter table public.telecom_transactions add column if not exists wallet_transaction_id uuid references public.wallet_transactions(id) on delete set null;
alter table public.telecom_transactions add column if not exists journal_id uuid references public.ledger_journals(id);
alter table public.telecom_transactions add column if not exists delivery_status text not null default 'accepted_sandbox'
  check (delivery_status in ('pending','accepted_sandbox','delivered','failed','reversed'));
alter table public.telecom_transactions add column if not exists operator_code text;
alter table public.telecom_transactions add column if not exists attempts integer not null default 0 check (attempts >= 0);
alter table public.telecom_transactions add column if not exists webhook_payload jsonb;
-- Les anciennes lignes sandbox ne sont pas marquées « delivered ».
update public.telecom_transactions set delivery_status = 'accepted_sandbox' where delivery_status = 'delivered' and delivered_at is null;

alter table public.payment_transactions add column if not exists wallet_transaction_id uuid references public.wallet_transactions(id) on delete set null;
alter table public.payment_transactions add column if not exists journal_id uuid references public.ledger_journals(id);
alter table public.payment_transactions add column if not exists provider_status text;
alter table public.payment_transactions add column if not exists signature_verified boolean not null default false;
alter table public.payment_transactions add column if not exists webhook_event_id text;

alter table public.notifications add column if not exists language text not null default 'fr' check (language in ('fr','ht','en'));
alter table public.audit_logs add column if not exists company_id uuid;
create index if not exists idx_audit_logs_company on public.audit_logs(company_id, created_at desc);

-- =========================
-- 3. INVARIANT COMPTABLE : JOURNAL ÉQUILIBRÉ À LA VALIDATION (DIFFÉRÉ)
-- =========================
-- Extension de l'écrivain interne : conservation de metadata (sandbox, source, explication).
create or replace function public._insert_balanced_journal(p_payload jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_key text := p_payload->>'idempotency_key';
  v_desc text := p_payload->>'description';
  v_source_type text := p_payload->>'source_type';
  v_source_id uuid := nullif(p_payload->>'source_id','')::uuid;
  v_lines jsonb := p_payload->'lines';
  v_metadata jsonb := coalesce(p_payload->'metadata', '{}'::jsonb);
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

  insert into public.ledger_journals (description, source_type, source_id, idempotency_key, posted_by, metadata)
  values (v_desc, v_source_type, v_source_id, v_key, auth.uid(), v_metadata)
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
create or replace function public.enforce_journal_balanced_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_journal_balanced(new.journal_id);
  return null;
end;
$$;

drop trigger if exists trg_ledger_entries_balanced on public.ledger_entries;
create constraint trigger trg_ledger_entries_balanced
  after insert on public.ledger_entries
  deferrable initially deferred
  for each row execute function public.enforce_journal_balanced_trigger();

-- =========================
-- 4. RATE LIMITING DISTRIBUÉ (PostgreSQL atomique, multi-isolates Workers)
-- =========================
create or replace function public.core_check_rate_limit(
  p_scope text, p_key text, p_limit integer default 20, p_window_seconds integer default 60
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_scope_key text := left(coalesce(p_scope, '') || ':' || coalesce(p_key, ''), 200);
  v_row public.rate_limit_counters%rowtype;
  v_now timestamptz := now();
begin
  if auth.uid() is null or p_limit is null or p_limit < 1 or p_window_seconds < 1 then
    raise exception 'Parametres de limitation invalides';
  end if;
  insert into public.rate_limit_counters (scope_key, hits, window_start)
  values (v_scope_key, 1, v_now)
  on conflict (scope_key) do update
    set hits = case when rate_limit_counters.window_start + (p_window_seconds || ' seconds')::interval < v_now
                    then 1 else rate_limit_counters.hits + 1 end,
        window_start = case when rate_limit_counters.window_start + (p_window_seconds || ' seconds')::interval < v_now
                            then v_now else rate_limit_counters.window_start end
  returning * into v_row;
  if v_row.hits > p_limit then
    return jsonb_build_object('allowed', false, 'remaining', 0,
      'retry_after', greatest(1, ceil(extract(epoch from (v_row.window_start + (p_window_seconds || ' seconds')::interval - v_now)))::integer));
  end if;
  return jsonb_build_object('allowed', true, 'remaining', greatest(0, p_limit - v_row.hits), 'retry_after', 0);
end;
$$;

-- =========================
-- 5. VÉRIFICATION DE SIGNATURE WEBHOOK (HMAC-SHA256, refus par défaut)
-- =========================
create or replace function public.core_verify_webhook_signature(
  p_provider_code text, p_payload text, p_signature text, p_timestamp text
)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  v_secret text;
  v_ts bigint;
  v_expected text;
begin
  select value->>'webhook_secret' into v_secret
  from public.system_settings where key = 'webhook_secrets';
  if v_secret is null or length(v_secret) < 16 or p_signature is null or p_timestamp is null then
    return false;
  end if;
  begin
    v_ts := p_timestamp::bigint;
  exception when others then
    return false;
  end;
  if abs(extract(epoch from now())::bigint - v_ts) > 300 then return false; end if;
  v_expected := encode(public.hmac(p_timestamp || '.' || p_payload, v_secret, 'sha256'), 'hex');
  return v_expected = p_signature;
end;
$$;

-- =========================
-- 6. CORRECTIFS DES RPC EXISTANTES (sans régression)
-- =========================
-- 6.1 Contrôle d'accès sur compute_credit_score (SECURITY DEFINER)
create or replace function public.compute_credit_score(p_user_id uuid, p_amount integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_kyc kyc_status;
  v_limit public.credit_limits%rowtype;
  v_age integer;
  v_previous_loans integer := 0;
  v_repaid_loans integer := 0;
  v_late_payments integer := 0;
  v_defaults integer := 0;
  v_current_outstanding integer := 0;
  v_recent_apps integer := 0;
  v_fraud_signals integer := 0;
  v_income integer := 0;
  v_score integer := 60;
  v_level integer := 1;
  v_risk text := 'low';
  v_decision text := 'APPROVE';
  v_reasons jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then raise exception 'Authentification requise'; end if;
  if p_user_id <> auth.uid() and not public.is_staff(auth.uid()) then
    raise exception 'Acces interdit au score d''un autre utilisateur';
  end if;

  select status into v_kyc from public.identity_verifications where user_id = p_user_id order by created_at desc limit 1;
  select * into v_limit from public.credit_limits where user_id = p_user_id limit 1;
  select greatest(0, floor(extract(epoch from (now() - created_at)) / 86400)::integer) into v_age from public.profiles where id = p_user_id;

  select count(*),
         count(*) filter (where status = 'REPAID'),
         count(*) filter (where status in ('OVERDUE','DEFAULTED')),
         count(*) filter (where status = 'DEFAULTED'),
         coalesce(sum(outstanding_amount), 0)::integer
    into v_previous_loans, v_repaid_loans, v_late_payments, v_defaults, v_current_outstanding
  from public.loans where user_id = p_user_id;

  select count(*) into v_recent_apps from public.credit_applications
  where user_id = p_user_id and created_at > now() - interval '30 days';
  select count(*) into v_fraud_signals from public.risk_events
  where user_id = p_user_id and resolved_at is null and severity in ('high','critical');

  if v_kyc is distinct from 'approved' then
    v_decision := 'REJECT'; v_risk := 'high';
    v_reasons := v_reasons || '["KYC non approuve"]'::jsonb;
  end if;
  if coalesce(v_age, 0) < 7 then
    v_score := v_score - 20;
    v_reasons := v_reasons || '["Compte trop recent (< 7 jours)"]'::jsonb;
  end if;
  if v_limit.id is null then
    v_decision := 'REJECT'; v_risk := 'high';
    v_reasons := v_reasons || '["Aucune limite de credit configuree"]'::jsonb;
  elsif p_amount > v_limit.max_amount then
    v_decision := 'REJECT'; v_risk := 'high';
    v_reasons := v_reasons || jsonb_build_array(format('Montant superieur a la limite du niveau: %s HTG', v_limit.max_amount));
  end if;
  if v_current_outstanding > 0 then
    v_score := v_score - 15;
    v_reasons := v_reasons || '["Encours de credit existant"]'::jsonb;
  end if;
  if v_late_payments > 0 then
    v_score := v_score - (12 * least(v_late_payments, 3));
    v_reasons := v_reasons || jsonb_build_array(format('Retards de paiement: %s', v_late_payments));
  end if;
  if v_defaults > 0 then
    v_score := v_score - (30 * least(v_defaults, 2));
    v_risk := 'critical';
    v_reasons := v_reasons || jsonb_build_array(format('Defauts de paiement: %s', v_defaults));
  end if;
  if v_recent_apps > 3 then
    v_score := v_score - 15;
    v_reasons := v_reasons || '["Trop de demandes sur 30 jours"]'::jsonb;
  end if;
  if v_fraud_signals > 0 then
    v_decision := 'REJECT'; v_risk := 'critical';
    v_reasons := v_reasons || '["Signalements de risque non resolus"]'::jsonb;
  end if;
  if v_repaid_loans > 0 then
    v_score := v_score + 10;
    v_reasons := v_reasons || '["Remboursements anterieurs verifies"]'::jsonb;
  end if;

  v_score := greatest(0, least(100, v_score));
  v_level := coalesce(v_limit.level, 1);
  if v_defaults > 0 or v_score < 35 then v_decision := 'REJECT'; end if;
  if v_decision = 'APPROVE' then
    v_risk := case when v_score >= 75 then 'low' when v_score >= 50 then 'medium' else 'high' end;
  end if;

  return jsonb_build_object(
    'score', v_score, 'level', v_level, 'risk_level', v_risk,
    'recommended_decision', v_decision, 'reasons', v_reasons,
    'max_amount', coalesce(v_limit.max_amount, 0), 'model_version', '1.0',
    'factors', jsonb_build_object(
      'kyc', v_kyc, 'account_age_days', coalesce(v_age, 0),
      'previous_loans', v_previous_loans, 'repaid_loans', v_repaid_loans,
      'late_payments', v_late_payments, 'defaults', v_defaults,
      'current_outstanding', v_current_outstanding, 'recent_applications_30d', v_recent_apps,
      'fraud_signals', v_fraud_signals, 'declared_income', v_income
    )
  );
end;
$$;

-- 6.2 Correction du chemin REJECT (v_loan non assigné) et prise en charge de company_id / idempotency_key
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
  v_loan_id uuid;
begin
  if v_actor is null or not public.has_permission(v_actor, 'loans.approve') then
    raise exception 'Permission insuffisante: loans.approve';
  end if;
  if p_decision not in ('APPROVE','REJECT') then raise exception 'Decision invalide'; end if;
  if p_reason is null or length(p_reason) < 5 then raise exception 'Motif requis (>=5 caracteres)'; end if;

  select * into v_app from public.credit_applications where id = p_application_id for update;
  if not found then raise exception 'Demande introuvable'; end if;
  if v_app.status not in ('submitted','under_review') then raise exception 'Demande deja traitee'; end if;

  v_status := case when p_decision = 'APPROVE' then 'approved'::application_status else 'rejected'::application_status end;
  update public.credit_applications
  set status = v_status, decision_reason = p_reason, reviewed_by = v_actor, reviewed_at = now(), updated_at = now()
  where id = p_application_id;

  if p_decision = 'APPROVE' then
    insert into public.loans
      (application_id, user_id, product_id, principal_amount, fee_amount, total_due,
       outstanding_amount, term_days, status, due_date, company_id)
    values
      (v_app.id, v_app.user_id, v_app.product_id, v_app.amount, v_app.fee_amount,
       v_app.total_repayable, v_app.total_repayable, v_app.term_days, 'APPROVED',
       current_date + v_app.term_days, v_app.company_id)
    returning * into v_loan;
    v_loan_id := v_loan.id;

    insert into public.loan_schedules (loan_id, installment_no, due_date, principal_due, fee_due, total_due)
    values (v_loan.id, 1, v_loan.due_date, v_loan.principal_amount, v_loan.fee_amount, v_loan.total_due);
  end if;

  insert into public.notifications (user_id, channel, title, body, status, event_type, related_id)
  values (v_app.user_id, 'in_app',
    case when p_decision = 'APPROVE' then 'Credit approuve — acceptation requise' else 'Demande refusee' end,
    case when p_decision = 'APPROVE' then 'Un agent a approuve votre demande. Consultez les conditions et acceptez-les explicitement.' else p_reason end,
    'sent', 'application_reviewed', v_app.id);

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values, company_id)
  values (v_actor, 'credit_application.review', 'credit_applications', v_app.id,
    jsonb_build_object('status', v_app.status),
    jsonb_build_object('status', v_status, 'reason', p_reason, 'loan_id', v_loan_id), v_app.company_id);

  return jsonb_build_object('application_id', v_app.id, 'status', v_status, 'loan_id', v_loan_id);
end;
$$;

-- 6.3 submit_credit_application : verrouillage idempotent + colonne idempotency_key + KYC requis du produit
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
  v_score_id uuid;
begin
  if v_user is null then raise exception 'Authentification requise'; end if;
  if not public.has_permission(v_user, 'loans.apply') then raise exception 'Permission insuffisante: loans.apply'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then raise exception 'Cle d''idempotence invalide'; end if;

  select * into v_existing from public.credit_applications
    where user_id = v_user and idempotency_key = p_idempotency_key limit 1;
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
    raise exception 'Duree invalide';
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
    v_reason := 'Refus automatique (regles de risque): ' || (v_score->>'reasons');
    insert into public.risk_events (user_id, event_type, severity, message, details)
    values (v_user, 'application_auto_reject', (v_score->>'risk_level')::risk_level,
      'Demande refusee par les regles explicables', v_score);
  else
    v_status := 'submitted';
  end if;

  insert into public.credit_applications
    (user_id, product_id, amount, term_days, purpose, status, fee_amount, total_repayable,
     eligibility, decision_reason, submitted_at, metadata, idempotency_key)
  values
    (v_user, v_product.id, p_amount, p_term_days, p_purpose, v_status, v_fee, v_total,
     v_score, v_reason, now(), jsonb_build_object('idempotency_key', p_idempotency_key, 'sandbox', true), p_idempotency_key)
  returning * into v_app;

  insert into public.credit_scores
    (user_id, score, level, risk_level, recommended_decision, reasons, factors, model_version, calculated_by, application_id)
  values (v_user, (v_score->>'score')::integer, (v_score->>'level')::integer,
    (v_score->>'risk_level')::risk_level, v_score->>'recommended_decision',
    v_score->'reasons', v_score->'factors', '1.0', v_user, v_app.id)
  returning id into v_score_id;

  update public.credit_applications set score_id = v_score_id where id = v_app.id;

  insert into public.notifications (user_id, channel, title, body, status, event_type, related_id)
  values (v_user, 'in_app', 'Demande enregistree',
    case when v_status = 'rejected' then 'Votre demande a ete refusee selon les regles de risque. Un agent peut la reexaminer.'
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
-- 7. DURCISSEMENT RLS / GRANTS (moindre privilège)
-- =========================
-- NOTE : RLS activée (déjà en place) sur toutes les tables métier ; pas de FORCE RLS afin que
-- les RPC SECURITY DEFINER (propriétaire postgres) puissent écrire au nom d'un client vérifié.
-- Le contournement client est bloqué par les grants (retrait INSERT/UPDATE/DELETE) et les politiques durcies.

-- Retrait des écritures directes côté client : toutes les écritures financières passent par RPC SECURITY DEFINER.
revoke insert, update, delete on all tables in schema public from authenticated;
grant insert on public.identity_verifications, public.support_tickets to authenticated;
grant update (full_name, phone, address, city, department, occupation, language) on public.profiles to authenticated;
revoke select on public.system_settings from anon;

drop policy if exists kyc_insert on public.identity_verifications;
create policy kyc_insert on public.identity_verifications for insert
  with check ((user_id = auth.uid() and status = 'submitted') or public.is_admin(auth.uid()));
drop policy if exists kyc_update on public.identity_verifications;
drop policy if exists apps_insert on public.credit_applications;
drop policy if exists apps_update on public.credit_applications;
drop policy if exists scores_staff on public.credit_scores;
drop policy if exists pay_insert on public.loan_payments;
drop policy if exists pay_staff_update on public.loan_payments;
drop policy if exists telecom_tx_insert on public.telecom_transactions;
drop policy if exists audit_insert on public.audit_logs;
drop policy if exists notif_staff on public.notifications;
drop policy if exists disb_staff on public.disbursements;
drop policy if exists ptx_staff on public.payment_transactions;
drop policy if exists wallets_staff on public.wallets;
drop policy if exists wtx_staff on public.wallet_transactions;
drop policy if exists loans_staff on public.loans;
drop policy if exists schedules_staff on public.loan_schedules;
drop policy if exists limits_admin on public.credit_limits;
drop policy if exists ledger_journals_admin on public.ledger_journals;
drop policy if exists ledger_entries_admin on public.ledger_entries;

drop policy if exists settings_read on public.system_settings;
create policy settings_read on public.system_settings for select using (public.is_staff(auth.uid()));

-- RLS des nouvelles tables core
alter table public.core_modules enable row level security;
drop policy if exists core_modules_read on public.core_modules;
create policy core_modules_read on public.core_modules for select using (true);
drop policy if exists core_modules_admin on public.core_modules;
create policy core_modules_admin on public.core_modules for all using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

alter table public.fee_rules enable row level security;
drop policy if exists fee_rules_read on public.fee_rules;
create policy fee_rules_read on public.fee_rules for select using (is_active = true or public.is_staff(auth.uid()));
drop policy if exists fee_rules_admin on public.fee_rules;
create policy fee_rules_admin on public.fee_rules for all using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

alter table public.score_levels enable row level security;
drop policy if exists score_levels_read on public.score_levels;
create policy score_levels_read on public.score_levels for select using (true);
drop policy if exists score_levels_admin on public.score_levels;
create policy score_levels_admin on public.score_levels for all using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

alter table public.score_review_requests enable row level security;
drop policy if exists score_review_select on public.score_review_requests;
create policy score_review_select on public.score_review_requests for select
  using (user_id = auth.uid() or public.is_staff(auth.uid()));

alter table public.disputes enable row level security;
drop policy if exists disputes_select on public.disputes;
create policy disputes_select on public.disputes for select
  using (user_id = auth.uid() or public.is_staff(auth.uid()));

alter table public.rate_limit_counters enable row level security;

commit;
