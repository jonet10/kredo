-- Seed: roles, permissions, products, providers, ledger accounts, settings

begin;

-- Roles
insert into public.user_roles (name, description) values
  ('client','Client final'),
  ('admin','Administrateur plateforme'),
  ('credit_agent','Agent de credit'),
  ('finance_manager','Gestionnaire financier'),
  ('partner','Partenaire financier')
on conflict (name) do nothing;

-- Permissions (granular)
insert into public.permissions (code, description) values
  ('users.read','Lire utilisateurs'),
  ('users.manage','Gerer utilisateurs'),
  ('kyc.review','Verifier KYC'),
  ('loans.read','Lire prets'),
  ('loans.apply','Demander credit'),
  ('loans.review','Analyser demandes'),
  ('loans.approve','Approuver prets'),
  ('loans.disburse','Decaisser'),
  ('payments.read','Lire paiements'),
  ('payments.reconcile','Rapprocher paiements'),
  ('ledger.read','Lire grand livre'),
  ('reports.read','Lire rapports'),
  ('settings.manage','Gerer parametres'),
  ('products.manage','Gerer produits'),
  ('audit.read','Lire audit')
on conflict (code) do nothing;

-- Role-permission mapping
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.user_roles r, public.permissions p
where r.name = 'admin'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.user_roles r join public.permissions p on p.code in ('users.read','kyc.review','loans.read','loans.review','loans.approve','payments.read','reports.read','audit.read')
where r.name = 'credit_agent'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.user_roles r join public.permissions p on p.code in ('loans.read','loans.disburse','payments.read','payments.reconcile','ledger.read','reports.read','audit.read')
where r.name = 'finance_manager'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.user_roles r join public.permissions p on p.code in ('loans.apply','loans.read','payments.read')
where r.name = 'client'
on conflict do nothing;

-- Default emergency credit products (configurable)
insert into public.credit_products (code,name,description,product_type,min_amount,max_amount,min_term_days,max_term_days,fee_type,fee_value,penalty_type,penalty_value,is_active,requires_kyc,config)
values
  ('EMERGENCY_7D','Microcrédit d''urgence 7 jours','Petit crédit d''urgence remboursable sous 7 jours. Frais indicatifs configurables.','emergency',250,1500,7,7,'flat',250,'flat',100,true,true,'{"amount_presets":[250,500,1000,1500],"demo":true}'::jsonb),
  ('EMERGENCY_14D','Microcrédit d''urgence 14 jours','Crédit d''urgence remboursable sous 14 jours.','emergency',500,3000,14,14,'percent',10,'percent',5,true,true,'{"amount_presets":[500,1000,1500,2000,3000],"demo":true}'::jsonb),
  ('EMERGENCY_30D','Microcrédit 30 jours','Crédit court terme remboursable sous 30 jours.','emergency',1000,5000,30,30,'percent',12,'percent',5,true,true,'{"amount_presets":[1000,1500,2000,3000,5000],"demo":true}'::jsonb)
on conflict (code) do nothing;

-- Payment providers (sandbox by default)
insert into public.payment_providers (code,name,type,is_active,is_sandbox,config) values
  ('sandbox','Fournisseur Sandbox','sandbox',true,true,'{"note":"Simulation only. No real money."}'::jsonb),
  ('moncash','MonCash (non configure)','mobile_money',false,true,'{"status":"adapter_ready","real_enabled":false}'::jsonb),
  ('natcash','NatCash (non configure)','mobile_money',false,true,'{"status":"adapter_ready","real_enabled":false}'::jsonb),
  ('bank_transfer','Virement bancaire (manuel)','bank',false,true,'{"status":"manual"}'::jsonb)
on conflict (code) do nothing;

-- Telecom providers (sandbox by default)
insert into public.telecom_providers (code,name,is_active,is_sandbox,config) values
  ('sandbox_telco','Telecom Sandbox','true',true,'{"note":"Simulation only. No real top-up."}'::jsonb),
  ('digicel','Digicel Haiti (non configure)',false,true,'{"status":"adapter_ready"}'::jsonb),
  ('natcom','Natcom Haiti (non configure)',false,true,'{"status":"adapter_ready"}'::jsonb)
on conflict (code) do nothing;

-- Ledger accounts (minimal chart of accounts)
insert into public.ledger_accounts (code,name,type,currency,is_system) values
  ('1000','Caisse / Comptes de tresorerie (partenaire)','asset','HTG',true),
  ('1100','Prets aux clients - principal','asset','HTG',true),
  ('1101','Prets aux clients - frais','asset','HTG',true),
  ('1200','Paiements en attente de rapprochement','asset','HTG',true),
  ('2000','Fonds partenaires / dettes de financement','liability','HTG',true),
  ('2100','Portefeuille client en suivi (passif interne)','liability','HTG',true),
  ('4000','Revenus de frais','income','HTG',true),
  ('4100','Revenus de penalites','income','HTG',true),
  ('5000','Pertes sur creances irrecouvrables','expense','HTG',true)
on conflict (code) do nothing;

-- System settings / feature flags
insert into public.system_settings (key,value,description) values
  ('feature_flags','{"disbursements_real":false,"repayments_real":false,"wallet_custody":false,"marketplace":false,"telecom_real":false,"kyc_provider_real":false}','Feature flags securite'),
  ('credit_limits','{"level_1":500,"level_2":1000,"level_3":1500,"level_4":3000,"level_5":5000}','Limites indicatives par niveau'),
  ('app_config','{"currency":"HTG","market":"HT","languages":["fr","ht","en"],"demo_mode":true}','Configuration generale')
on conflict (key) do nothing;

commit;
