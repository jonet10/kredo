-- KREDO — ROLLBACK DES MIGRATIONS PHASE 4 (20261226000100 .. 20261226000400)
-- Exécuter uniquement sur validation humaine, après restauration éventuelle de
-- supabase/backups/20261226_pre_module_snapshot.json pour les lignes créées.
-- Puis réappliquer 20261225004214_rls_policies.sql et 20261225004300_grants_rpcs.sql
-- afin de restaurer exactement les politiques et RPC d'origine.

begin;

-- 1. Suppression du trigger de solde différé
drop trigger if exists trg_ledger_entries_balanced on public.ledger_entries;

-- 2. Suppression des functions ajoutées par la Phase 4
drop function if exists public.core_wallet_post(uuid, text, text, text, integer, uuid, integer, jsonb, text);
drop function if exists public.core_wallet_hold(uuid, integer, text, text);
drop function if exists public.core_wallet_release(uuid, integer, text, text);
drop function if exists public.core_wallet_reconcile(uuid);
drop function if exists public.core_wallet_statement(uuid, integer);
drop function if exists public.core_telecom_order(text, text, text, text); -- signature réelle (p_offer_code,p_phone,p_operator,p_idempotency_key)
drop function if exists public.core_telecom_reverse(uuid, text);
drop function if exists public.core_recompute_score(uuid, uuid, integer);
drop function if exists public.core_request_score_review(text, uuid, jsonb);
drop function if exists public.core_decide_score_review(uuid, text, text);
drop function if exists public.core_accrue_penalty(uuid, integer, text, text);
drop function if exists public.core_refresh_loan_status(uuid);
drop function if exists public.core_submit_business_application(uuid, text, integer, integer, text, text);
drop function if exists public.core_open_dispute(text, uuid, uuid, text, jsonb);
drop function if exists public.core_resolve_dispute(uuid, text, text, uuid);
drop function if exists public.core_create_company(text, text, text, text, text, text, text, text, text);
drop function if exists public.core_manage_company_member(uuid, uuid, text, boolean);
drop function if exists public.core_submit_company_kyc(uuid, text, text, text, text, text);
drop function if exists public.core_review_company_kyc(uuid, text, text, integer);
drop function if exists public.core_upsert_company_financials(uuid, integer, integer, integer, integer, integer, text);
drop function if exists public.core_is_company_member(uuid, uuid, text[]);
drop function if exists public.core_effective_fee(text, text, integer);
drop function if exists public.core_check_rate_limit(text, text, integer, integer);
drop function if exists public.core_verify_webhook_signature(text, text, text, text);
drop function if exists public.enforce_journal_balanced_trigger();

-- 3. Suppression des tables ajoutées (cascade : policies incluses)
drop table if exists public.rate_limit_counters;
drop table if exists public.disputes;
drop table if exists public.score_review_requests;
drop table if exists public.score_levels;
drop table if exists public.fee_rules;
drop table if exists public.core_modules;
drop table if exists public.telecom_offers;
drop table if exists public.company_financials;
drop table if exists public.company_kyc;
drop table if exists public.company_members;
drop table if exists public.company_establishments;
drop table if exists public.companies cascade;

-- 4. Suppression des données seed ajoutées (sans toucher aux 3 produits d'origine)
delete from public.credit_products where code in (
  'PERSONAL_30D','HEALTH_14D','EDUCATION_60D','FAMILY_30D',
  'BUSINESS_STOCK_30D','BUSINESS_WORKING_CAPITAL_45D','BUSINESS_EQUIPMENT_90D',
  'BUSINESS_DEVELOPMENT_120D','BUSINESS_SEASONAL_60D');
delete from public.ledger_accounts where code in ('2101','4200');
delete from public.permissions where code in (
  'companies.read','companies.create','companies.manage','companies.kyc_review',
  'scores.read','scores.review','telecom.read','telecom.order','telecom.reconcile',
  'wallet.read','wallet.manage','disputes.open','disputes.review','modules.manage',
  'fees.manage','mfa.enforce');
delete from public.system_settings where key in ('score_model','module_policy');

-- 5. Retrait des colonnes ajoutées
alter table public.telecom_transactions
  drop column if exists delivery_status, drop column if exists operator_code,
  drop column if exists attempts, drop column if exists webhook_payload,
  drop column if exists journal_id, drop column if exists wallet_transaction_id,
  drop column if exists loan_id, drop column if exists offer_id;
alter table public.wallet_transactions
  drop column if exists journal_id, drop column if exists idempotency_key,
  drop column if exists balance_after, drop column if exists fee_amount,
  drop column if exists company_id, drop column if exists scope;
alter table public.payment_transactions
  drop column if exists wallet_transaction_id, drop column if exists journal_id,
  drop column if exists provider_status, drop column if exists signature_verified,
  drop column if exists webhook_event_id;
alter table public.credit_scores
  drop column if exists model_version, drop column if exists calculated_by,
  drop column if exists application_id, drop column if exists company_id,
  drop column if exists score_delta;
alter table public.loans drop column if exists company_id, drop column if exists penalty_accrued, drop column if exists closed_reason;
alter table public.credit_applications
  drop column if exists company_id, drop column if exists applicant_kind,
  drop column if exists idempotency_key, drop column if exists score_id;
alter table public.credit_products
  drop column if exists category, drop column if exists target_segment,
  drop column if exists min_score_level, drop column if exists eligibility_rules;
alter table public.wallets
  drop column if exists wallet_type, drop column if exists company_id,
  drop column if exists ledger_account_code, drop column if exists display_currency;
alter table public.notifications drop column if exists language;
alter table public.audit_logs drop column if exists company_id;

-- 6. Restauration des contraintes d'origine
do $$
begin
  if exists (select 1 from pg_constraint where conname = 'credit_products_product_type_check') then
    alter table public.credit_products drop constraint credit_products_product_type_check;
  end if;
  if exists (select 1 from pg_constraint where conname = 'telecom_transactions_product_type_check') then
    alter table public.telecom_transactions drop constraint telecom_transactions_product_type_check;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'wallets_user_id_key') then
    alter table public.wallets add constraint wallets_user_id_key unique (user_id);
  end if;
end $$;
alter table public.credit_products
  add constraint credit_products_product_type_check
  check (product_type in ('emergency','commercial','telecom'));
alter table public.telecom_transactions
  add constraint telecom_transactions_product_type_check
  check (product_type in ('airtime','data_bundle'));

-- 7. Restauration des grants d'origine (politiques et RPC : réappliquer les migrations 4,5,6)
grant select on public.system_settings to anon;
grant insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated, service_role;

commit;

-- ÉTAPES OBLIGATOIRES APRÈS CE SCRIPT :
--   psql> \i supabase/migrations/20261225004214_rls_policies.sql
--   psql> \i supabase/migrations/20261225004216_financial_rpcs.sql  (restaure _insert_balanced_journal / compute_credit_score)
--   psql> \i supabase/migrations/20261225004300_grants_rpcs.sql     (restaure submit/review/accept/disburse/repay + grants)
--   psql> \i supabase/migrations/20261225004215_seed.sql            (si permissions/frais réinitialisés)
-- Vérifier ensuite : npm run lint && npm run typecheck && npm test && npm run test:e2e
