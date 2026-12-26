-- KREDO BUSINESS - GRANTS TABLES MODULES
-- Les tables créées par les migrations Phase 4 n'ont pas reçu les grants initiaux
-- (le grant "all on all tables" de 20261225004300 ne couvre pas les tables nouvelles).
-- On accorde SELECT à authenticated (les RPCs SECURITY DEFINER restent la seule voie d'écriture)
-- et ALL à service_role (usage serveur).
begin;

grant usage on schema public to anon, authenticated, service_role;

grant select on public.core_modules, public.fee_rules, public.score_levels,
  public.score_review_requests, public.disputes, public.rate_limit_counters,
  public.companies, public.company_establishments, public.company_members,
  public.company_kyc, public.company_financials, public.telecom_offers
  to authenticated;

grant all on public.core_modules, public.fee_rules, public.score_levels,
  public.score_review_requests, public.disputes, public.rate_limit_counters,
  public.companies, public.company_establishments, public.company_members,
  public.company_kyc, public.company_financials, public.telecom_offers
  to service_role;

commit;
