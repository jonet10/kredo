-- KREDO CORE — moteur partagé : scoring configurable, wallet adossé au ledger,
-- commandes telecom sandbox par adaptateurs, pénalités conformes, litiges et révision de score.
-- Aucun flux réel : tous les adaptateurs externes restent désactivés tant que feature_flags_* = false.

begin;

-- =========================
-- 1. CATALOGUE TELECOM
-- =========================
create table if not exists public.telecom_offers (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.telecom_providers(id) on delete cascade,
  code text not null unique,
  name text not null,
  offer_type text not null check (offer_type in ('airtime','data_bundle','mixed')),
  amount_htg integer not null check (amount_htg > 0),
  minutes integer not null default 0 check (minutes >= 0),
  data_mb integer not null default 0 check (data_mb >= 0),
  validity_days integer not null default 7 check (validity_days > 0),
  requires_kyc boolean not null default true,
  is_active boolean not null default true,
  is_sandbox boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_telecom_offers_provider on public.telecom_offers(provider_id);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'fk_telecom_tx_offer') then
    alter table public.telecom_transactions
      add constraint fk_telecom_tx_offer foreign key (offer_id) references public.telecom_offers(id) on delete set null;
  end if;
end $$;

alter table public.telecom_offers enable row level security;
drop policy if exists telecom_offers_read on public.telecom_offers;
create policy telecom_offers_read on public.telecom_offers for select
  using ((is_active = true and exists (select 1 from public.telecom_providers p where p.id = provider_id and p.is_active = true)) or public.is_staff(auth.uid()));

-- =========================
-- 2. FRAIS / COMMISSIONS CENTRALISÉS
-- =========================
create or replace function public.core_effective_fee(p_module text, p_operation text, p_amount integer)
returns integer language sql stable security definer set search_path = public as $$
  select coalesce(
    (select case when fr.fee_type = 'flat' then fr.fee_value
                 else round(p_amount * fr.fee_value / 100.0)::integer end
     from public.fee_rules fr
     where fr.module = p_module and fr.operation = p_operation and fr.is_active = true
     order by fr.created_at desc limit 1), 0);
$$;

-- =========================
-- 3. KREDO SCORE — 5 NIVEAUX CONFIGURABLES, EXPLICABLE, TRAÇABLE, RÉVISABLE
-- =========================
create or replace function public.core_recompute_score(
  p_user_id uuid, p_company_id uuid default null, p_amount integer default 0
)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_base jsonb;
  v_score integer;
  v_level integer;
  v_reasons jsonb;
  v_factors jsonb;
  v_risk text;
  v_decision text;
  v_max_amount integer;
  v_prev_score integer;
  v_score_id uuid;
  v_kyc kyc_status;
  v_company public.companies%rowtype;
  v_fin public.company_financials%rowtype;
  v_company_outstanding integer := 0;
  v_company_loans integer := 0;
  v_company_repaid integer := 0;
begin
  if v_actor is null then raise exception 'Authentification requise'; end if;
  if v_actor <> p_user_id and not public.is_staff(v_actor) then
    raise exception 'Acces interdit au calcul de score d''un autre utilisateur';
  end if;

  if p_company_id is null then
    v_base := public.compute_credit_score(p_user_id, greatest(0, coalesce(p_amount, 0)));
    v_score := (v_base->>'score')::integer;
    v_reasons := v_base->'reasons';
    v_factors := v_base->'factors';
    v_risk := v_base->>'risk_level';
    v_decision := v_base->>'recommended_decision';
  else
    if not (public.core_is_company_member(v_actor, p_company_id, array['owner','manager','accountant']) or public.is_staff(v_actor)) then
      raise exception 'Permission insuffisante sur cette entreprise';
    end if;
    select * into v_company from public.companies where id = p_company_id;
    if not found then raise exception 'Entreprise introuvable'; end if;
    v_kyc := v_company.kyc_status;
    select * into v_fin from public.company_financials where company_id = p_company_id order by updated_at desc limit 1;
    select count(*), count(*) filter (where status = 'REPAID'), coalesce(sum(outstanding_amount), 0)::integer
      into v_company_loans, v_company_repaid, v_company_outstanding
    from public.loans where company_id = p_company_id;

    v_score := 55;
    v_reasons := '[]'::jsonb;
    if v_kyc = 'approved' then v_score := v_score + 15; else
      v_score := v_score - 20;
      v_reasons := v_reasons || '["KYC entreprise non approuve"]'::jsonb;
    end if;
    if v_fin.id is not null and v_fin.declared_capacity >= greatest(0, coalesce(p_amount, 0)) then
      v_score := v_score + 10;
      v_reasons := v_reasons || '["Capacite financiere declaree coherente"]'::jsonb;
    end if;
    if v_company_repaid > 0 then
      v_score := v_score + 10;
      v_reasons := v_reasons || '["Financements professionnels rembourses"]'::jsonb;
    end if;
    if v_company_outstanding > 0 then
      v_score := v_score - 10;
      v_reasons := v_reasons || '["Encours professionnel en cours"]'::jsonb;
    end if;
    if v_company_outstanding > v_company.credit_limit_max and v_company.credit_limit_max > 0 then
      v_score := v_score - 15;
      v_reasons := v_reasons || '["Depassement de la limite entreprise"]'::jsonb;
    end if;
    v_score := greatest(0, least(100, v_score));
    v_risk := case when v_score >= 75 then 'low' when v_score >= 50 then 'medium' when v_score >= 30 then 'high' else 'critical' end;
    v_decision := case when v_score >= 60 and v_kyc = 'approved' then 'APPROVE' else 'REVIEW' end;
    v_factors := jsonb_build_object(
      'company_kyc', v_kyc, 'declared_capacity', coalesce(v_fin.declared_capacity, 0),
      'company_loans', v_company_loans, 'company_repaid', v_company_repaid,
      'company_outstanding', v_company_outstanding, 'credit_limit_max', v_company.credit_limit_max);
  end if;

  select level, max_amount_htg into v_level, v_max_amount
  from public.score_levels where v_score between min_score and max_score order by level limit 1;
  if v_level is null then
    v_level := least(5, greatest(1, ceil(v_score / 20.0)::integer));
    v_max_amount := case v_level when 1 then 500 when 2 then 1000 when 3 then 1500 when 4 then 3000 else 5000 end;
  end if;
  if p_company_id is not null then v_max_amount := greatest(v_max_amount, 0); end if;

  select score into v_prev_score from public.credit_scores
  where user_id = p_user_id and company_id is not distinct from p_company_id
  order by calculated_at desc limit 1;

  insert into public.credit_scores
    (user_id, company_id, score, level, risk_level, recommended_decision, reasons, factors,
     model_version, calculated_by, score_delta, application_id)
  values
    (p_user_id, p_company_id, v_score, v_level, v_risk::risk_level, v_decision, v_reasons, v_factors,
     '2.0', v_actor, case when v_prev_score is null then null else v_score - v_prev_score end, null)
  returning id into v_score_id;

  if p_company_id is null then
    -- Promotion de niveau fondée sur le score vérifié (jamais modifiable directement par le client).
    update public.credit_limits
    set level = v_level,
        max_amount = v_max_amount,
        available_amount = greatest(0, v_max_amount - outstanding_amount),
        reason = 'Recalcul automatique du score (modele 2.0)',
        updated_by = v_actor, updated_at = now()
    where user_id = p_user_id;
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values, company_id)
  values (v_actor, 'score.recomputed', 'credit_scores', v_score_id,
    jsonb_build_object('previous_score', v_prev_score),
    jsonb_build_object('score', v_score, 'level', v_level, 'model_version', '2.0', 'company_id', p_company_id),
    p_company_id);

  return jsonb_build_object(
    'score_id', v_score_id, 'score', v_score, 'level', v_level, 'risk_level', v_risk,
    'recommended_decision', v_decision, 'max_amount', v_max_amount, 'model_version', '2.0',
    'reasons', v_reasons, 'factors', v_factors, 'score_delta',
    case when v_prev_score is null then null else v_score - v_prev_score end);
end;
$$;

create or replace function public.core_request_score_review(
  p_reason text, p_company_id uuid default null, p_evidence jsonb default '{}'::jsonb
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_score public.credit_scores%rowtype;
  v_req public.score_review_requests%rowtype;
begin
  if v_actor is null then raise exception 'Authentification requise'; end if;
  if p_reason is null or length(trim(p_reason)) < 10 then raise exception 'Motif detaille requis (>=10 caracteres)'; end if;
  if p_company_id is not null and not public.core_is_company_member(v_actor, p_company_id, array['owner','manager']) then
    raise exception 'Permission insuffisante sur cette entreprise';
  end if;
  select * into v_score from public.credit_scores
  where user_id = v_actor and company_id is not distinct from p_company_id
  order by calculated_at desc limit 1;

  insert into public.score_review_requests
    (user_id, company_id, score_id, reason, evidence, requested_by)
  values (v_actor, p_company_id, v_score.id, trim(p_reason), coalesce(p_evidence, '{}'::jsonb), v_actor)
  returning * into v_req;

  insert into public.notifications (user_id, channel, title, body, status, event_type, related_id)
  values (v_actor, 'in_app', 'Demande de revision du score enregistree',
    'Un responsable habilite examinera votre demande. Le score reste inchange jusqu''a decision.',
    'sent', 'score_review_requested', v_req.id);
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, new_values, company_id)
  values (v_actor, 'score.review.request', 'score_review_requests', v_req.id,
    jsonb_build_object('reason', trim(p_reason), 'score_id', v_score.id), p_company_id);
  return jsonb_build_object('request_id', v_req.id, 'status', v_req.status);
end;
$$;

create or replace function public.core_decide_score_review(
  p_request_id uuid, p_decision text, p_note text
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_req public.score_review_requests%rowtype;
  v_status text;
begin
  if v_actor is null or not public.has_permission(v_actor, 'scores.review') then
    raise exception 'Permission insuffisante: scores.review';
  end if;
  if p_decision not in ('APPROVE','REJECT') then raise exception 'Decision invalide'; end if;
  if p_note is null or length(trim(p_note)) < 5 then raise exception 'Note de decision requise'; end if;
  select * into v_req from public.score_review_requests where id = p_request_id for update;
  if not found then raise exception 'Demande de revision introuvable'; end if;
  if v_req.status not in ('pending','under_review') then raise exception 'Demande deja traitee'; end if;
  v_status := case when p_decision = 'APPROVE' then 'approved' else 'rejected' end;
  update public.score_review_requests
  set status = v_status, reviewed_by = v_actor, decision_note = trim(p_note), resolved_at = now()
  where id = p_request_id;
  insert into public.notifications (user_id, channel, title, body, status, event_type, related_id)
  values (v_req.user_id, 'in_app', 'Decision sur votre revision de score', trim(p_note), 'sent', 'score_review_decided', v_req.id);
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values, company_id)
  values (v_actor, 'score.review.decide', 'score_review_requests', v_req.id,
    jsonb_build_object('status', v_req.status), jsonb_build_object('status', v_status, 'note', trim(p_note)), v_req.company_id);
  return jsonb_build_object('request_id', v_req.id, 'status', v_status);
end;
$$;

-- =========================
-- 4. WALLET — MOUVEMENTS ADOSSÉS AU LEDGER, RÉSERVATIONS, RAPPROCHEMENT
-- =========================
-- Écrivain interne : exécution interdite aux clients, appelé uniquement par les RPC autorisées.
create or replace function public.core_wallet_post(
  p_wallet_id uuid, p_idempotency_key text, p_type text, p_direction text,
  p_amount integer, p_journal_id uuid, p_fee_amount integer default 0,
  p_metadata jsonb default '{}'::jsonb, p_description text default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_wallet public.wallets%rowtype;
  v_existing public.wallet_transactions%rowtype;
  v_tx public.wallet_transactions%rowtype;
  v_delta integer;
  v_new_balance integer;
begin
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then raise exception 'Cle d''idempotence invalide'; end if;
  if p_amount is null or p_amount <= 0 or p_fee_amount < 0 then raise exception 'Montant invalide'; end if;
  if p_direction not in ('credit','debit') then raise exception 'Sens invalide'; end if;
  if p_journal_id is null then raise exception 'Ecriture comptable obligatoire (journal_id requis)'; end if;
  if not exists (select 1 from public.ledger_journals where id = p_journal_id) then
    raise exception 'Journal introuvable';
  end if;

  select * into v_existing from public.wallet_transactions where idempotency_key = p_idempotency_key limit 1;
  if found then return jsonb_build_object('idempotent', true, 'wallet_transaction_id', v_existing.id, 'balance_after', v_existing.balance_after); end if;

  select * into v_wallet from public.wallets where id = p_wallet_id for update;
  if not found then raise exception 'Portefeuille introuvable'; end if;

  v_delta := p_amount + p_fee_amount;
  v_new_balance := v_wallet.available_balance + case when p_direction = 'credit' then v_delta else -v_delta end;
  if v_new_balance < 0 then raise exception 'Solde de suivi insuffisant (aucun fonds reel detenu)'; end if;

  update public.wallets set available_balance = v_new_balance, updated_at = now() where id = p_wallet_id;

  insert into public.wallet_transactions
    (wallet_id, user_id, type, direction, amount, balance_after, fee_amount, journal_id,
     idempotency_key, company_id, scope, reference, metadata)
  values
    (v_wallet.id, v_wallet.user_id, p_type, p_direction, p_amount, v_new_balance, p_fee_amount,
     p_journal_id, p_idempotency_key, v_wallet.company_id,
     case when v_wallet.company_id is null then 'personal' else 'business' end,
     p_description, coalesce(p_metadata, '{}'::jsonb))
  returning * into v_tx;

  return jsonb_build_object('idempotent', false, 'wallet_transaction_id', v_tx.id, 'balance_after', v_new_balance);
end;
$$;

create or replace function public.core_wallet_hold(
  p_wallet_id uuid, p_amount integer, p_idempotency_key text, p_reason text
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_wallet public.wallets%rowtype;
  v_journal uuid;
  v_post jsonb;
begin
  if v_actor is null or p_amount is null or p_amount <= 0 then raise exception 'Parametres invalides'; end if;
  select * into v_wallet from public.wallets where id = p_wallet_id for update;
  if not found then raise exception 'Portefeuille introuvable'; end if;
  if v_wallet.user_id <> v_actor and not public.is_staff(v_actor) then raise exception 'Acces interdit a ce portefeuille'; end if;
  if v_wallet.available_balance < p_amount then raise exception 'Solde disponible insuffisant pour la reservation'; end if;

  v_journal := public._insert_balanced_journal(jsonb_build_object(
    'idempotency_key', 'hold:' || p_idempotency_key,
    'description', 'Reservation de suivi: ' || coalesce(p_reason, ''),
    'source_type', 'wallet_hold', 'metadata', jsonb_build_object('sandbox', true), 'lines', jsonb_build_array(
      jsonb_build_object('account', '2100', 'debit', p_amount, 'credit', 0, 'memo', 'Solde disponible reserve'),
      jsonb_build_object('account', '2101', 'debit', 0, 'credit', p_amount, 'memo', 'Fonds reserves en suivi'))));
  -- core_wallet_post met déjà à jour available_balance ; seule la réservation est incrémentée ici.
  update public.wallets set pending_balance = pending_balance + p_amount, updated_at = now() where id = p_wallet_id;
  v_post := public.core_wallet_post(p_wallet_id, 'wthold:' || p_idempotency_key, 'wallet_hold', 'debit', p_amount, v_journal, 0,
    jsonb_build_object('reason', p_reason, 'reservation', true), 'Reservation ' || coalesce(p_reason, ''));
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, new_values, company_id)
  values (v_actor, 'wallet.hold', 'wallets', p_wallet_id, jsonb_build_object('amount', p_amount, 'journal_id', v_journal), v_wallet.company_id);
  return v_post;
end;
$$;

create or replace function public.core_wallet_release(
  p_wallet_id uuid, p_amount integer, p_idempotency_key text, p_reason text
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_wallet public.wallets%rowtype;
  v_journal uuid;
  v_post jsonb;
begin
  if v_actor is null or p_amount is null or p_amount <= 0 then raise exception 'Parametres invalides'; end if;
  select * into v_wallet from public.wallets where id = p_wallet_id for update;
  if not found then raise exception 'Portefeuille introuvable'; end if;
  if v_wallet.user_id <> v_actor and not public.is_staff(v_actor) then raise exception 'Acces interdit a ce portefeuille'; end if;
  if v_wallet.pending_balance < p_amount then raise exception 'Solde reserve insuffisant'; end if;

  v_journal := public._insert_balanced_journal(jsonb_build_object(
    'idempotency_key', 'release:' || p_idempotency_key,
    'description', 'Liberation de reservation: ' || coalesce(p_reason, ''),
    'source_type', 'wallet_release', 'metadata', jsonb_build_object('sandbox', true), 'lines', jsonb_build_array(
      jsonb_build_object('account', '2101', 'debit', p_amount, 'credit', 0, 'memo', 'Reservation liberee'),
      jsonb_build_object('account', '2100', 'debit', 0, 'credit', p_amount, 'memo', 'Retour au solde disponible'))));
  -- core_wallet_post met déjà à jour available_balance ; seule la réservation est diminuée ici.
  update public.wallets set pending_balance = pending_balance - p_amount, updated_at = now() where id = p_wallet_id;
  v_post := public.core_wallet_post(p_wallet_id, 'wtrel:' || p_idempotency_key, 'wallet_release', 'credit', p_amount, v_journal, 0,
    jsonb_build_object('reason', p_reason, 'release', true), 'Liberation ' || coalesce(p_reason, ''));
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, new_values, company_id)
  values (v_actor, 'wallet.release', 'wallets', p_wallet_id, jsonb_build_object('amount', p_amount, 'journal_id', v_journal), v_wallet.company_id);
  return v_post;
end;
$$;

create or replace function public.core_wallet_reconcile(p_wallet_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_wallet public.wallets%rowtype;
  v_movement_available bigint := 0;
  v_ledger_available bigint := 0;
  v_ledger_reserved bigint := 0;
  v_ledger_advances bigint := 0;
begin
  if v_actor is null then raise exception 'Authentification requise'; end if;
  select * into v_wallet from public.wallets where id = p_wallet_id;
  if not found then raise exception 'Portefeuille introuvable'; end if;
  if v_wallet.user_id <> v_actor and not public.is_staff(v_actor) then raise exception 'Acces interdit'; end if;

  select coalesce(sum(case when direction = 'credit' then amount + fee_amount else -(amount + fee_amount) end), 0)
    into v_movement_available from public.wallet_transactions where wallet_id = p_wallet_id;

  -- Soldes comptables rattachés aux journaux de ce portefeuille (ledger = source de vérité).
  select
    coalesce(sum(case when a.code = '2100' then e.credit - e.debit else 0 end), 0),
    coalesce(sum(case when a.code = '2101' then e.credit - e.debit else 0 end), 0),
    coalesce(sum(case when a.code = '1200' then e.debit - e.credit else 0 end), 0)
  into v_ledger_available, v_ledger_reserved, v_ledger_advances
  from public.wallet_transactions wtx
  join public.ledger_entries e on e.journal_id = wtx.journal_id
  join public.ledger_accounts a on a.id = e.account_id
  where wtx.wallet_id = p_wallet_id;

  return jsonb_build_object(
    'wallet_id', p_wallet_id, 'wallet_type', v_wallet.wallet_type,
    'custodial_funds_held', 0,
    'available_balance', v_wallet.available_balance, 'pending_balance', v_wallet.pending_balance,
    'borrowed_balance', v_wallet.borrowed_balance, 'repaid_balance', v_wallet.repaid_balance,
    'movement_sum_available', v_movement_available::integer,
    'movement_delta', v_wallet.available_balance - v_movement_available::integer,
    'movement_reconciled', v_wallet.available_balance = v_movement_available::integer,
    'ledger_tracking_balance', v_ledger_available::integer,
    'ledger_reserved_balance', v_ledger_reserved::integer,
    'ledger_sandbox_advances', v_ledger_advances::integer,
    'scope_note', 'Portefeuille de suivi et de crédits (non custodial). Le grand livre reste la source de vérité comptable.');
end;
$$;

create or replace function public.core_wallet_statement(
  p_company_id uuid default null, p_limit integer default 100
)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_rows jsonb;
begin
  if v_actor is null then raise exception 'Authentification requise'; end if;
  if p_company_id is not null and not public.core_is_company_member(v_actor, p_company_id) and not public.is_staff(v_actor) then
    raise exception 'Acces interdit a cette entreprise';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', wtx.id, 'created_at', wtx.created_at, 'type', wtx.type, 'direction', wtx.direction,
    'amount', wtx.amount, 'fee_amount', wtx.fee_amount, 'balance_after', wtx.balance_after,
    'reference', wtx.reference, 'journal_id', wtx.journal_id, 'metadata', wtx.metadata,
    'scope', wtx.scope, 'company_id', wtx.company_id)), '[]'::jsonb)
  into v_rows
  from (select * from public.wallet_transactions
        where (user_id = v_actor or (p_company_id is not null and company_id = p_company_id))
          and (p_company_id is not null or company_id is null)
        order by created_at desc limit least(greatest(p_limit, 1), 500)) wtx;
  return jsonb_build_object('company_id', p_company_id, 'transactions', v_rows);
end;
$$;

revoke all on function public.core_wallet_post(uuid, text, text, text, integer, uuid, integer, jsonb, text) from public, anon, authenticated;

-- =========================
-- 5. TELECOM — COMMANDES SANDBOX VIA ADAPTATEUR, LEDGER & WALLET
-- =========================
create or replace function public.core_telecom_order(
  p_offer_code text, p_phone text, p_operator text, p_idempotency_key text
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_offer public.telecom_offers%rowtype;
  v_provider public.telecom_providers%rowtype;
  v_existing public.telecom_transactions%rowtype;
  v_tx public.telecom_transactions%rowtype;
  v_wallet public.wallets%rowtype;
  v_flag boolean;
  v_detected text;
  v_digits text;
  v_score jsonb;
  v_fee integer;
  v_total integer;
  v_journal uuid;
  v_post jsonb;
begin
  if v_actor is null then raise exception 'Authentification requise'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then raise exception 'Cle d''idempotence invalide'; end if;
  select value->>'telecom_real' into v_flag from public.system_settings where key = 'feature_flags';
  if v_flag is distinct from false then
    raise exception 'Integrations operateurs reelles non autorisees (sandbox uniquement)';
  end if;

  select * into v_existing from public.telecom_transactions where idempotency_key = p_idempotency_key limit 1;
  if found then
    return jsonb_build_object('idempotent', true, 'sandbox', true, 'transaction_id', v_existing.id,
      'status', v_existing.status, 'delivery_status', v_existing.delivery_status, 'reference', v_existing.reference);
  end if;

  select * into v_offer from public.telecom_offers where code = p_offer_code and is_active = true;
  if not found then raise exception 'Offre telecom indisponible'; end if;
  select * into v_provider from public.telecom_providers where id = v_offer.provider_id and is_active = true and is_sandbox = true;
  if not found then raise exception 'Adaptateur operateur inactif ou non sandbox'; end if;
  if p_operator is distinct from v_provider.code then
    raise exception 'Operateur incompatible avec l''offre selectionnee';
  end if;

  v_digits := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if length(v_digits) <> 11 or left(v_digits, 3) <> '509' then
    raise exception 'Numero haitien invalide (format +509 XXXXXXXX attendu)';
  end if;
  v_detected := case when substring(v_digits from 4 for 2) in ('34','37') then 'digicel'
                     when substring(v_digits from 4 for 2) in ('38','39') then 'natcom' else 'unknown' end;
  if v_detected <> p_operator and p_operator in ('digicel','natcom') then
    raise exception 'Numero non coherent avec l''operateur choisi';
  end if;

  v_score := public.compute_credit_score(v_actor, v_offer.amount_htg);
  if v_score->>'recommended_decision' = 'REJECT' then
    raise exception 'Non eligible selon les regles de risque: %', v_score->>'reasons';
  end if;

  v_fee := public.core_effective_fee('telecom', 'order', v_offer.amount_htg);
  v_total := v_offer.amount_htg + v_fee;

  insert into public.telecom_transactions
    (user_id, provider_id, phone_number, operator, product_type, amount, fee_amount, total_due,
     status, delivery_status, reference, idempotency_key, offer_id, operator_code, attempts, metadata)
  values
    (v_actor, v_provider.id, p_phone, p_operator, v_offer.offer_type, v_offer.amount_htg,
     v_fee, v_total, 'pending', 'accepted_sandbox', 'SANDBOX-TEL-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),
     p_idempotency_key, v_offer.id, p_operator, 1,
     jsonb_build_object('sandbox', true, 'delivered', false, 'adapter', 'sandbox_telco',
       'message', 'Aucune recharge reelle effectuee; aucune API operateur officielle active.', 'offer_code', p_offer_code))
  returning * into v_tx;

  v_journal := public._insert_balanced_journal(jsonb_build_object(
    'idempotency_key', 'telecom:' || p_idempotency_key,
    'description', 'Commande telecom sandbox ' || v_offer.code,
    'source_type', 'telecom_order', 'source_id', v_tx.id,
    'metadata', jsonb_build_object('sandbox', true, 'delivered', false, 'offer_code', p_offer_code),
    'lines', jsonb_build_array(
      jsonb_build_object('account', '1200', 'debit', v_total, 'credit', 0, 'memo', 'Avance telecom sandbox a rapprocher'),
      jsonb_build_object('account', '1000', 'debit', 0, 'credit', v_offer.amount_htg, 'memo', 'Valeur faciale sandbox'))
      || case when v_fee > 0 then jsonb_build_array(
      jsonb_build_object('account', '4000', 'debit', 0, 'credit', v_fee, 'memo', 'Frais de service'))
      else '[]'::jsonb end));

  select * into v_wallet from public.wallets where user_id = v_actor and company_id is null for update;
  if not found then raise exception 'Portefeuille personnel introuvable'; end if;
  update public.wallets set borrowed_balance = borrowed_balance + v_total, updated_at = now() where id = v_wallet.id;
  v_post := public.core_wallet_post(v_wallet.id, 'wtel:' || p_idempotency_key, 'telecom_order', 'credit',
    v_offer.amount_htg, v_journal, v_fee,
    jsonb_build_object('telecom_transaction_id', v_tx.id, 'offer_code', p_offer_code, 'sandbox', true),
    'Commande telecom sandbox ' || v_tx.reference);

  update public.telecom_transactions
  set journal_id = v_journal, wallet_transaction_id = (v_post->>'wallet_transaction_id')::uuid,
      status = 'pending', delivery_status = 'accepted_sandbox', updated_at = now()
  where id = v_tx.id;

  insert into public.notifications (user_id, channel, title, body, status, event_type, related_id)
  values (v_actor, 'in_app', 'Commande telecom sandbox enregistree',
    'Aucune recharge reelle effectuee. Montant suivi dans votre portefeuille de credits.',
    'sent', 'telecom_order_sandbox', v_tx.id);
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, new_values)
  values (v_actor, 'telecom.order.sandbox', 'telecom_transactions', v_tx.id,
    jsonb_build_object('offer', p_offer_code, 'amount', v_offer.amount_htg, 'fee', v_fee, 'journal_id', v_journal, 'delivery_status', 'accepted_sandbox'));

  return jsonb_build_object('idempotent', false, 'sandbox', true, 'transaction_id', v_tx.id,
    'status', 'pending', 'delivery_status', 'accepted_sandbox', 'reference', v_tx.reference,
    'amount', v_offer.amount_htg, 'fee_amount', v_fee, 'total_due', v_total, 'journal_id', v_journal);
end;
$$;

create or replace function public.core_telecom_reverse(
  p_transaction_id uuid, p_reason text
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_tx public.telecom_transactions%rowtype;
  v_journal uuid;
  v_wallet public.wallets%rowtype;
begin
  if v_actor is null or not public.has_permission(v_actor, 'payments.reconcile') then
    raise exception 'Permission insuffisante: payments.reconcile';
  end if;
  if p_reason is null or length(trim(p_reason)) < 5 then raise exception 'Motif requis'; end if;
  select * into v_tx from public.telecom_transactions where id = p_transaction_id for update;
  if not found then raise exception 'Transaction introuvable'; end if;
  if v_tx.delivery_status not in ('accepted_sandbox','failed') then raise exception 'Statut non annulable'; end if;

  v_journal := public._insert_balanced_journal(jsonb_build_object(
    'idempotency_key', 'telecrev:' || v_tx.id::text,
    'description', 'Annulation commande telecom sandbox: ' || trim(p_reason),
    'source_type', 'telecom_reversal', 'source_id', v_tx.id,
    'metadata', jsonb_build_object('sandbox', true, 'reversal_of', v_tx.id),
    'lines', jsonb_build_array(
      jsonb_build_object('account', '1000', 'debit', v_tx.amount, 'credit', 0, 'memo', 'Annulation valeur faciale'))
      || case when v_tx.fee_amount > 0 then jsonb_build_array(
      jsonb_build_object('account', '4000', 'debit', v_tx.fee_amount, 'credit', 0, 'memo', 'Annulation frais'))
      else '[]'::jsonb end
      || jsonb_build_array(
      jsonb_build_object('account', '1200', 'debit', 0, 'credit', v_tx.total_due, 'memo', 'Extourne avance'))));

  update public.telecom_transactions
  set status = 'cancelled', delivery_status = 'reversed', failure_reason = trim(p_reason), updated_at = now()
  where id = v_tx.id;

  select * into v_wallet from public.wallets where user_id = v_tx.user_id and company_id is null for update;
  if v_wallet.id is not null then
    update public.wallets
    set borrowed_balance = greatest(0, borrowed_balance - v_tx.total_due),
        repaid_balance = repaid_balance + v_tx.total_due, updated_at = now()
    where id = v_wallet.id;
    perform public.core_wallet_post(v_wallet.id, 'wtelrev:' || v_tx.id::text, 'telecom_reversal', 'debit',
      v_tx.amount, v_journal, v_tx.fee_amount,
      jsonb_build_object('telecom_transaction_id', v_tx.id, 'reversal', true), 'Annulation ' || v_tx.reference);
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values)
  values (v_actor, 'telecom.order.reverse', 'telecom_transactions', v_tx.id,
    jsonb_build_object('status', v_tx.status, 'delivery_status', v_tx.delivery_status),
    jsonb_build_object('status', 'cancelled', 'delivery_status', 'reversed', 'journal_id', v_journal, 'reason', trim(p_reason)));
  return jsonb_build_object('transaction_id', v_tx.id, 'status', 'cancelled', 'delivery_status', 'reversed', 'journal_id', v_journal);
end;
$$;

-- =========================
-- 6. MICROCREDIT / BUSINESS — PÉNALITÉS CONFORMES & ÉCHÉANCES
-- =========================
create or replace function public.core_accrue_penalty(
  p_loan_id uuid, p_amount integer, p_idempotency_key text, p_reason text
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_loan public.loans%rowtype;
  v_product public.credit_products%rowtype;
  v_cap integer;
  v_journal uuid;
  v_wallet public.wallets%rowtype;
begin
  if v_actor is null or not (public.has_permission(v_actor, 'loans.approve') or public.has_permission(v_actor, 'payments.reconcile')) then
    raise exception 'Permission insuffisante pour appliquer une penalite';
  end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Montant invalide'; end if;
  if p_reason is null or length(trim(p_reason)) < 5 then raise exception 'Motif conforme requis'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then raise exception 'Cle d''idempotence invalide'; end if;
  select * into v_loan from public.loans where id = p_loan_id for update;
  if not found then raise exception 'Pret introuvable'; end if;
  if v_loan.status in ('REPAID','CANCELLED','DRAFT','APPROVED','ACCEPTED') then
    raise exception 'Statut incompatible avec une penalite';
  end if;
  select * into v_product from public.credit_products where id = v_loan.product_id;
  v_cap := case when v_product.penalty_type = 'flat' then v_product.penalty_value
                when v_product.penalty_type = 'percent' then round(v_loan.principal_amount * v_product.penalty_value / 100.0)::integer
                else 0 end;
  if v_product.penalty_type = 'none' or v_cap = 0 then
    raise exception 'Aucune penalite configurable autorisee pour ce produit';
  end if;
  if v_loan.penalty_amount + p_amount > v_cap then
    raise exception 'Plafond de penalite depasse (% HTG)', v_cap;
  end if;

  v_journal := public._insert_balanced_journal(jsonb_build_object(
    'idempotency_key', 'penalty:' || p_idempotency_key,
    'description', 'Penalite conforme: ' || trim(p_reason),
    'source_type', 'penalty', 'source_id', v_loan.id,
    'metadata', jsonb_build_object('sandbox', true, 'reason', trim(p_reason)),
    'lines', jsonb_build_array(
      jsonb_build_object('account', '1100', 'debit', p_amount, 'credit', 0, 'memo', 'Penalite a recouvrer'),
      jsonb_build_object('account', '4100', 'debit', 0, 'credit', p_amount, 'memo', 'Revenu de penalite'))));

  update public.loans
  set penalty_amount = penalty_amount + p_amount,
      total_due = total_due + p_amount,
      outstanding_amount = outstanding_amount + p_amount,
      updated_at = now()
  where id = v_loan.id;

  select * into v_wallet from public.wallets where user_id = v_loan.user_id and company_id is null for update;
  if v_wallet.id is not null then
    update public.wallets set borrowed_balance = borrowed_balance + p_amount, updated_at = now() where id = v_wallet.id;
    perform public.core_wallet_post(v_wallet.id, 'wtpen:' || p_idempotency_key, 'penalty', 'credit', p_amount, v_journal, 0,
      jsonb_build_object('loan_id', v_loan.id, 'reason', trim(p_reason)), 'Penalite ' || v_loan.id::text);
  end if;

  insert into public.notifications (user_id, channel, title, body, status, event_type, related_id)
  values (v_loan.user_id, 'in_app', 'Penalite appliquee', trim(p_reason) || ' (' || p_amount || ' HTG)',
    'sent', 'loan_penalty', v_loan.id);
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values, company_id)
  values (v_actor, 'loan.penalty.accrue', 'loans', v_loan.id,
    jsonb_build_object('penalty_amount', v_loan.penalty_amount),
    jsonb_build_object('amount', p_amount, 'reason', trim(p_reason), 'journal_id', v_journal), v_loan.company_id);
  return jsonb_build_object('loan_id', v_loan.id, 'amount', p_amount, 'journal_id', v_journal);
end;
$$;

create or replace function public.core_refresh_loan_status(p_loan_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_loan public.loans%rowtype;
  v_new loan_status;
begin
  if auth.uid() is null or not public.is_staff(auth.uid()) then raise exception 'Permission insuffisante'; end if;
  select * into v_loan from public.loans where id = p_loan_id for update;
  if not found then raise exception 'Pret introuvable'; end if;
  if v_loan.outstanding_amount <= 0 then return jsonb_build_object('loan_id', p_loan_id, 'status', v_loan.status); end if;
  if v_loan.due_date is null or v_loan.due_date >= current_date then
    return jsonb_build_object('loan_id', p_loan_id, 'status', v_loan.status);
  end if;
  v_new := case when current_date - v_loan.due_date > 90 then 'DEFAULTED'::loan_status else 'OVERDUE'::loan_status end;
  if v_new = v_loan.status then return jsonb_build_object('loan_id', p_loan_id, 'status', v_loan.status); end if;
  perform public.transition_loan_status(p_loan_id, v_new, 'Revision automatique des echeances (sandbox)');
  return jsonb_build_object('loan_id', p_loan_id, 'status', v_new);
end;
$$;

-- =========================
-- 7. DEMANDE DE FINANCEMENT PROFESSIONNEL (séparée du compte personnel)
-- =========================
create or replace function public.core_submit_business_application(
  p_company_id uuid, p_product_code text, p_amount integer, p_term_days integer,
  p_purpose text, p_idempotency_key text
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_company public.companies%rowtype;
  v_product public.credit_products%rowtype;
  v_existing public.credit_applications%rowtype;
  v_app public.credit_applications%rowtype;
  v_key text;
  v_score jsonb;
  v_fee integer;
  v_total integer;
  v_status application_status;
begin
  if v_actor is null then raise exception 'Authentification requise'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then raise exception 'Cle d''idempotence invalide'; end if;
  select * into v_company from public.companies where id = p_company_id;
  if not found or v_company.status <> 'active' or v_company.kyc_status <> 'approved' then
    raise exception 'Entreprise non active ou KYC non approuve';
  end if;
  if not public.core_is_company_member(v_actor, p_company_id, array['owner','manager']) then
    raise exception 'Permission insuffisante: proprietaire ou gestionnaire requis';
  end if;
  if p_amount > v_company.credit_limit_max - v_company.outstanding_amount then
    raise exception 'Montant au-dessus de la limite professionnelle autorisee';
  end if;

  v_key := 'biz:' || p_company_id::text || ':' || p_idempotency_key;
  select * into v_existing from public.credit_applications
  where company_id = p_company_id and idempotency_key = v_key limit 1;
  if found then
    return jsonb_build_object('idempotent', true, 'application_id', v_existing.id, 'status', v_existing.status);
  end if;

  select * into v_product from public.credit_products
  where code = p_product_code and is_active = true and product_type in ('commercial','stock','working_capital','equipment','development','seasonal');
  if not found then raise exception 'Produit professionnel indisponible'; end if;
  if p_amount < v_product.min_amount or p_amount > v_product.max_amount
     or p_term_days < v_product.min_term_days or p_term_days > v_product.max_term_days then
    raise exception 'Montant ou duree hors limites du produit';
  end if;

  v_score := public.core_recompute_score(v_actor, p_company_id, p_amount);
  v_fee := case when v_product.fee_type = 'percent'
                then round(p_amount * v_product.fee_value / 100.0)::integer else v_product.fee_value end;
  v_total := p_amount + v_fee;
  v_status := case when v_score->>'recommended_decision' = 'REJECT' then 'rejected'::application_status else 'submitted'::application_status end;

  insert into public.credit_applications
    (user_id, product_id, company_id, applicant_kind, amount, term_days, purpose, status,
     fee_amount, total_repayable, eligibility, decision_reason, submitted_at, score_id,
     metadata, idempotency_key)
  values
    (v_actor, v_product.id, p_company_id, 'business', p_amount, p_term_days, p_purpose, v_status,
     v_fee, v_total, v_score,
     case when v_status = 'rejected' then 'Refus automatique (regles de risque entreprise)' else null end,
     now(), (v_score->>'score_id')::uuid,
     jsonb_build_object('idempotency_key', v_key, 'sandbox', true, 'company_id', p_company_id), v_key)
  returning * into v_app;

  insert into public.notifications (user_id, channel, title, body, status, event_type, related_id)
  values (v_actor, 'in_app', 'Demande de financement professionnel enregistree',
    'Dossier en attente d''analyse humaine (mode sandbox).', 'sent', 'business_application_submitted', v_app.id);
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, new_values, company_id)
  values (v_actor, 'business.application.submit', 'credit_applications', v_app.id,
    jsonb_build_object('amount', p_amount, 'product', p_product_code, 'status', v_status, 'score', v_score->>'score'), p_company_id);
  return jsonb_build_object('idempotent', false, 'application_id', v_app.id, 'status', v_app.status,
    'fee_amount', v_app.fee_amount, 'total_repayable', v_app.total_repayable, 'score', v_score);
end;
$$;

-- =========================
-- 8. LITIGES / CONTESTATIONS
-- =========================
create or replace function public.core_open_dispute(
  p_entity_type text, p_entity_id uuid, p_company_id uuid, p_reason text, p_evidence jsonb default '{}'::jsonb
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_row public.disputes%rowtype;
begin
  if v_actor is null then raise exception 'Authentification requise'; end if;
  if p_reason is null or length(trim(p_reason)) < 10 then raise exception 'Motif detaille requis (>=10 caracteres)'; end if;
  if p_company_id is not null and not public.core_is_company_member(v_actor, p_company_id) then
    raise exception 'Acces interdit a cette entreprise';
  end if;
  insert into public.disputes (user_id, company_id, entity_type, entity_id, reason, evidence)
  values (v_actor, p_company_id, p_entity_type, p_entity_id, trim(p_reason), coalesce(p_evidence, '{}'::jsonb))
  returning * into v_row;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, new_values, company_id)
  values (v_actor, 'dispute.open', 'disputes', v_row.id,
    jsonb_build_object('entity_type', p_entity_type, 'entity_id', p_entity_id), p_company_id);
  return jsonb_build_object('dispute_id', v_row.id, 'status', v_row.status);
end;
$$;

create or replace function public.core_resolve_dispute(
  p_dispute_id uuid, p_decision text, p_resolution text, p_journal_id uuid default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_row public.disputes%rowtype;
  v_status text;
  v_amount integer := 0;
begin
  if v_actor is null or not public.has_permission(v_actor, 'payments.reconcile') then
    raise exception 'Permission insuffisante: payments.reconcile';
  end if;
  if p_decision not in ('RESOLVE','REJECT') then raise exception 'Decision invalide'; end if;
  if p_resolution is null or length(trim(p_resolution)) < 5 then raise exception 'Resolution motivee requise'; end if;
  select * into v_row from public.disputes where id = p_dispute_id for update;
  if not found then raise exception 'Litige introuvable'; end if;
  if v_row.status not in ('open','under_review') then raise exception 'Litige deja traite'; end if;

  if p_journal_id is not null then
    if not exists (select 1 from public.ledger_journals where id = p_journal_id) then
      raise exception 'Journal de regularisation introuvable';
    end if;
    select sum(e.debit)::integer into v_amount from public.ledger_entries e where e.journal_id = p_journal_id;
  end if;
  v_status := case when p_decision = 'RESOLVE' then 'resolved' else 'rejected' end;
  update public.disputes
  set status = v_status, resolution = trim(p_resolution), resolution_amount = v_amount,
      reviewed_by = v_actor, resolved_at = now()
  where id = p_dispute_id;
  insert into public.notifications (user_id, channel, title, body, status, event_type, related_id)
  values (v_row.user_id, 'in_app', 'Décision sur votre litige', trim(p_resolution), 'sent', 'dispute_resolved', v_row.id);
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values, company_id)
  values (v_actor, 'dispute.resolve', 'disputes', v_row.id,
    jsonb_build_object('status', v_row.status),
    jsonb_build_object('status', v_status, 'resolution', trim(p_resolution), 'journal_id', p_journal_id, 'amount', v_amount), v_row.company_id);
  return jsonb_build_object('dispute_id', v_row.id, 'status', v_status, 'resolution_amount', v_amount);
end;
$$;

commit;
