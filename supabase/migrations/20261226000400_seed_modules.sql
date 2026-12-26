-- KREDO — Seed versionné des 5 modules (additif, on conflict do nothing).
-- Aucune activation de flux réel : toutes les offres, produits et adaptateurs restent sandbox.

begin;

-- =========================
-- 1. PERMISSIONS & RBAC (moindre privilège)
-- =========================
insert into public.permissions (code, description) values
  ('companies.read', 'Consulter les profils entreprise autorises'),
  ('companies.create', 'Creer un profil entreprise'),
  ('companies.manage', 'Gerer les membres et le dossier entreprise'),
  ('companies.kyc_review', 'Examiner les dossiers KYC entreprise'),
  ('scores.read', 'Consulter le score et les facteurs autorises'),
  ('scores.review', 'Examiner les demandes de revision de score'),
  ('telecom.read', 'Consulter les offres et commandes telecom'),
  ('telecom.order', 'Passer une commande telecom sandbox'),
  ('telecom.reconcile', 'Annuler ou rapprocher une commande telecom'),
  ('wallet.read', 'Consulter les mouvements du portefeuille de suivi'),
  ('wallet.manage', 'Gerer les reservations et le rapprochement portefeuille'),
  ('disputes.open', 'Ouvrir un litige ou une contestation'),
  ('disputes.review', 'Instruire et trancher un litige'),
  ('modules.manage', 'Administrer le statut des modules'),
  ('fees.manage', 'Administrer les regles de frais et commissions'),
  ('mfa.enforce', 'Administrer la politique MFA')
on conflict (code) do nothing;

do $$
declare
  v_role text;
  v_perm text;
  v_role_id uuid;
  v_perm_id uuid;
  v_map jsonb := jsonb_build_object(
    'client', jsonb_build_array('companies.create','companies.read','scores.read','telecom.read','telecom.order','wallet.read','disputes.open'),
    'credit_agent', jsonb_build_array('companies.read','companies.kyc_review','scores.read','scores.review','disputes.review'),
    'finance_manager', jsonb_build_array('companies.read','scores.read','telecom.read','telecom.reconcile','wallet.read','wallet.manage','disputes.review','fees.manage'),
    'admin', jsonb_build_array('companies.read','companies.create','companies.manage','companies.kyc_review','scores.read','scores.review',
      'telecom.read','telecom.order','telecom.reconcile','wallet.read','wallet.manage','disputes.open','disputes.review','modules.manage','fees.manage','mfa.enforce')
  );
begin
  for v_role in select jsonb_object_keys(v_map) loop
    select id into v_role_id from public.user_roles where name = v_role;
    if v_role_id is null then continue; end if;
    for v_perm in select jsonb_array_elements_text(v_map->v_role) loop
      select id into v_perm_id from public.permissions where code = v_perm;
      if v_perm_id is not null then
        insert into public.role_permissions (role_id, permission_id) values (v_role_id, v_perm_id) on conflict do nothing;
      end if;
    end loop;
  end loop;
end $$;

-- =========================
-- 2. PLAN COMPTABLE ADDITIF
-- =========================
insert into public.ledger_accounts (code, name, type, currency, is_system) values
  ('2101', 'Fonds reserves en suivi (passif interne)', 'liability', 'HTG', true),
  ('4200', 'Commissions partenaires (a regler)', 'income', 'HTG', true)
on conflict (code) do nothing;

-- =========================
-- 3. CATÉGORIES MICROCREDIT & PRODUITS BUSINESS
-- =========================
update public.credit_products
set category = 'emergency', target_segment = 'personal'
where category is null and product_type = 'emergency';

insert into public.credit_products
  (code, name, description, product_type, category, target_segment, min_score_level,
   currency, min_amount, max_amount, min_term_days, max_term_days, fee_type, fee_value,
   penalty_type, penalty_value, is_active, requires_kyc, eligibility_rules, config)
values
  ('PERSONAL_30D', 'Crédit personnel 30 jours', 'Financement personnel avec conditions affichées avant acceptation.',
   'personal', 'personal', 'personal', 1, 'HTG', 1000, 10000, 30, 30, 'percent', 10, 'flat', 100, true, true,
   '{"kyc":"approved","max_outstanding_ratio":0.5}'::jsonb, '{"sandbox":true,"transparent_terms":true}'::jsonb),
  ('HEALTH_14D', 'Crédit santé 14 jours', 'Prise en charge de frais de santé (sandbox, aucun décaissement réel).',
   'health', 'health', 'personal', 1, 'HTG', 500, 5000, 14, 14, 'percent', 8, 'none', 0, true, true,
   '{"kyc":"approved"}'::jsonb, '{"sandbox":true,"transparent_terms":true}'::jsonb),
  ('EDUCATION_60D', 'Crédit éducation 60 jours', 'Frais scolaires et formation (sandbox).',
   'education', 'education', 'personal', 2, 'HTG', 2000, 15000, 60, 60, 'percent', 6, 'none', 0, true, true,
   '{"kyc":"approved","min_score_level":2}'::jsonb, '{"sandbox":true,"transparent_terms":true}'::jsonb),
  ('FAMILY_30D', 'Crédit familial 30 jours', 'Besoin familial ponctuel (sandbox).',
   'family', 'family', 'personal', 1, 'HTG', 1000, 8000, 30, 30, 'percent', 9, 'flat', 100, true, true,
   '{"kyc":"approved"}'::jsonb, '{"sandbox":true,"transparent_terms":true}'::jsonb),
  ('BUSINESS_STOCK_30D', 'Crédit de stock 30 jours', 'Renouvellement de stock pour entreprise vérifiée (sandbox).',
   'stock', 'stock', 'business', 2, 'HTG', 5000, 50000, 30, 30, 'percent', 8, 'flat', 500, true, true,
   '{"company_kyc":"approved","min_score_level":2}'::jsonb, '{"sandbox":true,"transparent_terms":true}'::jsonb),
  ('BUSINESS_WORKING_CAPITAL_45D', 'Crédit de fonds de roulement 45 jours', 'Trésorerie d''exploitation (sandbox).',
   'working_capital', 'working_capital', 'business', 2, 'HTG', 5000, 75000, 45, 45, 'percent', 10, 'flat', 500, true, true,
   '{"company_kyc":"approved","min_score_level":2}'::jsonb, '{"sandbox":true,"transparent_terms":true}'::jsonb),
  ('BUSINESS_EQUIPMENT_90D', 'Crédit d''équipement 90 jours', 'Acquisition de matériel professionnel (sandbox).',
   'equipment', 'equipment', 'business', 3, 'HTG', 10000, 100000, 90, 90, 'percent', 12, 'flat', 1000, true, true,
   '{"company_kyc":"approved","min_score_level":3}'::jsonb, '{"sandbox":true,"transparent_terms":true}'::jsonb),
  ('BUSINESS_DEVELOPMENT_120D', 'Crédit de développement 120 jours', 'Expansion d''activité (sandbox).',
   'development', 'development', 'business', 3, 'HTG', 15000, 150000, 120, 120, 'percent', 12, 'flat', 1500, true, true,
   '{"company_kyc":"approved","min_score_level":3}'::jsonb, '{"sandbox":true,"transparent_terms":true}'::jsonb),
  ('BUSINESS_SEASONAL_60D', 'Crédit saisonnier 60 jours', 'Pic d''activité saisonnière (sandbox).',
   'seasonal', 'seasonal', 'business', 2, 'HTG', 5000, 60000, 60, 60, 'percent', 9, 'flat', 500, true, true,
   '{"company_kyc":"approved","min_score_level":2}'::jsonb, '{"sandbox":true,"transparent_terms":true}'::jsonb)
on conflict (code) do nothing;

-- =========================
-- 4. OFFRES TELECOM SANDBOX (adaptateur sandbox uniquement)
-- =========================
insert into public.telecom_offers
  (provider_id, code, name, offer_type, amount_htg, minutes, data_mb, validity_days, requires_kyc, is_active, is_sandbox, config)
select p.id, v.code, v.name, v.offer_type, v.amount_htg, v.minutes, v.data_mb, v.validity_days,
       true, true, true, '{"sandbox":true,"delivered":false}'::jsonb
from public.telecom_providers p
cross join (values
  ('SANDBOX_AIRTIME_100', 'Minutes 100 HTG (sandbox)', 'airtime', 100, 60, 0, 7),
  ('SANDBOX_AIRTIME_200', 'Minutes 200 HTG (sandbox)', 'airtime', 200, 130, 0, 7),
  ('SANDBOX_AIRTIME_500', 'Minutes 500 HTG (sandbox)', 'airtime', 500, 350, 0, 15),
  ('SANDBOX_DATA_1GB', 'Forfait Internet 1 Go (sandbox)', 'data_bundle', 150, 0, 1024, 7),
  ('SANDBOX_DATA_3GB', 'Forfait Internet 3 Go (sandbox)', 'data_bundle', 350, 0, 3072, 30),
  ('SANDBOX_MIXED_300', 'Forfait mixte 300 HTG (sandbox)', 'mixed', 300, 180, 1024, 15)
) as v(code, name, offer_type, amount_htg, minutes, data_mb, validity_days)
where p.code = 'sandbox_telco'
on conflict (code) do nothing;

-- =========================
-- 5. KREDO SCORE — 5 NIVEAUX CONFIGURABLES
-- =========================
insert into public.score_levels (level, min_score, max_score, max_amount_htg, label_fr, label_ht, label_en, color) values
  (1, 0, 39, 500, 'Découverte', 'Dekouvèt', 'Starter', 'amber'),
  (2, 40, 54, 1000, 'En construction', 'An konstriksyon', 'Building', 'amber'),
  (3, 55, 69, 1500, 'Fiable', 'Fyab', 'Reliable', 'green'),
  (4, 70, 84, 3000, 'Solide', 'Solid', 'Strong', 'green'),
  (5, 85, 100, 5000, 'Excellent', 'Ekselan', 'Excellent', 'green')
on conflict (level) do nothing;

-- =========================
-- 6. REGISTRE DES 5 MODULES (statuts explicites, P2P exclu)
-- =========================
insert into public.core_modules
  (code, name_fr, name_ht, name_en, description_fr, description_ht, description_en,
   status, route, required_flags, blocked_reason_fr, blocked_reason_ht, blocked_reason_en, sort_order)
values
  ('microcredit', 'KREDO Microcrédit', 'KREDO Mikwokredi', 'KREDO Microcredit',
   'Crédits personnels (urgence, personnel, santé, éducation, familial) avec simulation et revue humaine.',
   'Prè pèsonèl (ijans, pèsonèl, sante, edikasyon, fanmi) ak similasyon ak revi imen.',
   'Personal loans (emergency, personal, health, education, family) with simulation and human review.',
   'sandbox', '/apply', '["disbursements_real","repayments_real"]'::jsonb,
   'Sandbox : décisions et écritures comptables réelles en base, aucun fonds réel décaissé ni agrément de microfinance.',
   'Sandbox : desizyon ak ekriti komtabl reyèl nan baz, okenn lajan reyèl voye ni agriman mikwofinans.',
   'Sandbox: real ledger entries and decisions in database, no real funds disbursed and no microfinance license.', 1),
  ('business', 'KREDO Business', 'KREDO Biznis', 'KREDO Business',
   'Profils entreprises, rôles dédiés, KYC entreprise et 5 produits de financement professionnel.',
   'Pwofil biznis, wòl espesyal, KYC biznis ak 5 pwodwi finansman pwofesyonèl.',
   'Company profiles, dedicated roles, business KYC and 5 business financing products.',
   'sandbox', '/business', '["disbursements_real"]'::jsonb,
   'Sandbox : profils entreprises et dossiers réels en base, aucun financement professionnel réel sans vérification et agrément.',
   'Sandbox : pwofil biznis ak dosye reyèl nan baz, okenn finansman pwofesyonèl reyèl san verifikasyon ni agriman.',
   'Sandbox: real company records in database, no real business funding without verification and licensing.', 2),
  ('telecom', 'KREDO Telecom', 'KREDO Telekom', 'KREDO Telecom',
   'Minutes, forfaits Internet et offres mixtes avec adaptateurs opérateurs extensibles.',
   'Minit, forfay Entènèt ak pakè melanje ak adaptatè operatè ki ka elaji.',
   'Airtime, data bundles and mixed plans with extensible operator adapters.',
   'sandbox', '/telecom', '["telecom_real"]'::jsonb,
   'Sandbox uniquement : aucune API officielle Digicel/Natcom ni contrat d''opérateur ; aucune recharge réelle effectuée.',
   'Sandbox sèlman : okenn API ofisyèl Digicel/Natcom ni kontra operatè ; okenn rechaj reyèl fèt.',
   'Sandbox only: no official Digicel/Natcom API or operator contract; no real top-up performed.', 3),
  ('wallet', 'KREDO Wallet', 'KREDO Bous', 'KREDO Wallet',
   'Portefeuille de suivi comptable et de crédits, adossé au ledger ; fonds réellement détenus : 0 HTG.',
   'Bous swivi komtabl ak kredi, ki baze sou liv lajan ; lajan reyèl ki kenbe: 0 HTG.',
   'Ledger-backed tracking and credit wallet; real custodial funds held: 0 HTG.',
   'sandbox', '/wallet', '["wallet_custody"]'::jsonb,
   'Aucun dépôt, transfert ou conservation de fonds réels : agrément de paiement et prestataires autorisés requis.',
   'Okenn depo, transfè oswa konsèvasyon lajan reyèl: agriman peman ak founisè otorize obligatwa.',
   'No deposits, transfers or custody of real funds: payment license and authorized providers required.', 4),
  ('score', 'KREDO Score', 'KREDO Skò', 'KREDO Score',
   'Score explicable à 5 niveaux configurables, traçable et révisable par un responsable habilité.',
   'Skò eksplikab ak 5 nivo konfigirab, trasab epi revizab pa yon responsab otorize.',
   'Explainable 5-level configurable score, traceable and reviewable by an authorized officer.',
   'sandbox', '/score', '[]'::jsonb,
   'Score indicatif en sandbox : facteurs non discriminatoires, jamais seul critère d''approbation.',
   'Skò endikatif nan sandbox: faktè ki pa diskriminatwa, pa janm sèl kritè apwobasyon.',
   'Indicative sandbox score: non-discriminatory factors, never the sole approval criterion.', 5)
on conflict (code) do nothing;

-- =========================
-- 7. FRAIS TRANSPARENTS (0 HTG en sandbox, extensibles)
-- =========================
insert into public.fee_rules (code, module, operation, fee_type, fee_value, currency, is_active, config) values
  ('TELECOM_ORDER_SANDBOX', 'telecom', 'order', 'flat', 0, 'HTG', true, '{"sandbox":true,"note":"Aucun frai preleve en sandbox"}'::jsonb),
  ('WALLET_STATEMENT', 'wallet', 'statement', 'flat', 0, 'HTG', true, '{"sandbox":true}'::jsonb),
  ('SCORE_REVIEW', 'score', 'review', 'flat', 0, 'HTG', true, '{"sandbox":true,"human_review":true}'::jsonb)
on conflict (code) do nothing;

-- =========================
-- 8. PARAMÈTRES SYSTÈME ADDITIFS (aucun secret)
-- =========================
insert into public.system_settings (key, value, description) values
  ('score_model', '{"model_version":"2.0","human_review_required":true,"non_discriminatory":true,"factors":["repayment_history","late_payments","closed_loans","kyc_level","account_age","business_activity","existing_debt","verified_capacity"],"protected_attributes":["race","religion","gender","disability","political_opinion"]}'::jsonb,
   'Modele de score explicable versionne, sans critere discriminatoire'),
  ('module_policy', '{"require_admin_mfa":false,"usd_display_rate":127.5,"usd_display_only":true,"p2p_enabled":false}'::jsonb,
   'MFA admin activable avant production, taux USD indicatif (affichage uniquement), P2P desactive definitivement')
on conflict (key) do nothing;

-- =========================
-- 9. GRANTS FINAUX (moindre privilège sur toutes les fonctions)
-- =========================
revoke all on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
revoke all on function public._insert_balanced_journal(jsonb) from public, anon, authenticated;
revoke all on function public.core_wallet_post(uuid, text, text, text, integer, uuid, integer, jsonb, text) from public, anon, authenticated;
revoke all on function public.core_verify_webhook_signature(text, text, text, text) from public, anon, authenticated;

commit;
