-- RLS policies and helper functions

begin;

-- Helper: check role
create or replace function public.has_role(p_user_id uuid, p_role text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.user_role_assignments ura
    join public.user_roles ur on ur.id = ura.role_id
    where ura.user_id = p_user_id and ur.name = p_role
  );
$$;

create or replace function public.is_admin(p_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(p_user_id, 'admin');
$$;

create or replace function public.is_staff(p_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_role_assignments ura
    join public.user_roles ur on ur.id = ura.role_id
    where ura.user_id = p_user_id and ur.name in ('admin','credit_agent','finance_manager')
  );
$$;

-- Enable RLS
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_role_assignments enable row level security;
alter table public.identity_verifications enable row level security;
alter table public.credit_products enable row level security;
alter table public.credit_limits enable row level security;
alter table public.credit_scores enable row level security;
alter table public.credit_applications enable row level security;
alter table public.loans enable row level security;
alter table public.loan_schedules enable row level security;
alter table public.payment_providers enable row level security;
alter table public.disbursements enable row level security;
alter table public.loan_payments enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.wallets enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.ledger_accounts enable row level security;
alter table public.ledger_journals enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.telecom_providers enable row level security;
alter table public.telecom_transactions enable row level security;
alter table public.partners enable row level security;
alter table public.notifications enable row level security;
alter table public.support_tickets enable row level security;
alter table public.risk_events enable row level security;
alter table public.audit_logs enable row level security;
alter table public.system_settings enable row level security;

-- PROFILES
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles for select using (auth.uid() = id or public.is_staff(auth.uid()));
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update using (auth.uid() = id or public.is_admin(auth.uid()));
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles for insert with check (auth.uid() = id or public.is_admin(auth.uid()));

-- ROLES/PERMISSIONS (read by staff, manage by admin)
drop policy if exists user_roles_read on public.user_roles;
create policy user_roles_read on public.user_roles for select using (auth.uid() is not null);
drop policy if exists permissions_read on public.permissions;
create policy permissions_read on public.permissions for select using (public.is_staff(auth.uid()));
drop policy if exists role_permissions_read on public.role_permissions;
create policy role_permissions_read on public.role_permissions for select using (public.is_staff(auth.uid()));
drop policy if exists ura_select on public.user_role_assignments;
create policy ura_select on public.user_role_assignments for select using (user_id = auth.uid() or public.is_staff(auth.uid()));
drop policy if exists ura_admin on public.user_role_assignments;
create policy ura_admin on public.user_role_assignments for all using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

-- IDENTITY VERIFICATIONS
drop policy if exists kyc_select on public.identity_verifications;
create policy kyc_select on public.identity_verifications for select using (user_id = auth.uid() or public.is_staff(auth.uid()));
drop policy if exists kyc_insert on public.identity_verifications;
create policy kyc_insert on public.identity_verifications for insert with check (user_id = auth.uid() or public.is_admin(auth.uid()));
drop policy if exists kyc_update on public.identity_verifications;
create policy kyc_update on public.identity_verifications for update using (user_id = auth.uid() or public.is_staff(auth.uid()));

-- CREDIT PRODUCTS (public read active, admin manage)
drop policy if exists products_read on public.credit_products;
create policy products_read on public.credit_products for select using (is_active = true or public.is_staff(auth.uid()));
drop policy if exists products_admin on public.credit_products;
create policy products_admin on public.credit_products for all using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

-- LIMITS/SCORES
drop policy if exists limits_select on public.credit_limits;
create policy limits_select on public.credit_limits for select using (user_id = auth.uid() or public.is_staff(auth.uid()));
drop policy if exists limits_admin on public.credit_limits;
create policy limits_admin on public.credit_limits for all using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));
drop policy if exists scores_select on public.credit_scores;
create policy scores_select on public.credit_scores for select using (user_id = auth.uid() or public.is_staff(auth.uid()));
drop policy if exists scores_staff on public.credit_scores;
create policy scores_staff on public.credit_scores for insert with check (public.is_staff(auth.uid()) or user_id = auth.uid());

-- APPLICATIONS
drop policy if exists apps_select on public.credit_applications;
create policy apps_select on public.credit_applications for select using (user_id = auth.uid() or public.is_staff(auth.uid()));
drop policy if exists apps_insert on public.credit_applications;
create policy apps_insert on public.credit_applications for insert with check (user_id = auth.uid());
drop policy if exists apps_update on public.credit_applications;
create policy apps_update on public.credit_applications for update using (user_id = auth.uid() or public.is_staff(auth.uid()));

-- LOANS / SCHEDULES
drop policy if exists loans_select on public.loans;
create policy loans_select on public.loans for select using (user_id = auth.uid() or public.is_staff(auth.uid()));
drop policy if exists loans_staff on public.loans;
create policy loans_staff on public.loans for all using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));
drop policy if exists schedules_select on public.loan_schedules;
create policy schedules_select on public.loan_schedules for select using (exists (select 1 from public.loans l where l.id = loan_id and (l.user_id = auth.uid() or public.is_staff(auth.uid()))));
drop policy if exists schedules_staff on public.loan_schedules;
create policy schedules_staff on public.loan_schedules for all using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));

-- PAYMENT PROVIDERS
drop policy if exists providers_read on public.payment_providers;
create policy providers_read on public.payment_providers for select using (is_active = true or public.is_staff(auth.uid()));
drop policy if exists providers_admin on public.payment_providers;
create policy providers_admin on public.payment_providers for all using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

-- DISBURSEMENTS / PAYMENTS / TX
drop policy if exists disb_select on public.disbursements;
create policy disb_select on public.disbursements for select using (user_id = auth.uid() or public.is_staff(auth.uid()));
drop policy if exists disb_staff on public.disbursements;
create policy disb_staff on public.disbursements for all using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));
drop policy if exists pay_select on public.loan_payments;
create policy pay_select on public.loan_payments for select using (user_id = auth.uid() or public.is_staff(auth.uid()));
drop policy if exists pay_insert on public.loan_payments;
create policy pay_insert on public.loan_payments for insert with check (user_id = auth.uid() or public.is_staff(auth.uid()));
drop policy if exists pay_staff_update on public.loan_payments;
create policy pay_staff_update on public.loan_payments for update using (public.is_staff(auth.uid()));
drop policy if exists ptx_select on public.payment_transactions;
create policy ptx_select on public.payment_transactions for select using (user_id = auth.uid() or public.is_staff(auth.uid()));
drop policy if exists ptx_staff on public.payment_transactions;
create policy ptx_staff on public.payment_transactions for all using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));

-- WALLETS
drop policy if exists wallets_select on public.wallets;
create policy wallets_select on public.wallets for select using (user_id = auth.uid() or public.is_staff(auth.uid()));
drop policy if exists wallets_staff on public.wallets;
create policy wallets_staff on public.wallets for all using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));
drop policy if exists wtx_select on public.wallet_transactions;
create policy wtx_select on public.wallet_transactions for select using (user_id = auth.uid() or public.is_staff(auth.uid()));
drop policy if exists wtx_staff on public.wallet_transactions;
create policy wtx_staff on public.wallet_transactions for all using (public.is_staff(auth.uid())) with check (public.is_staff(auth.uid()));

-- LEDGER (staff only)
drop policy if exists ledger_accounts_staff on public.ledger_accounts;
create policy ledger_accounts_staff on public.ledger_accounts for select using (public.is_staff(auth.uid()));
drop policy if exists ledger_journals_staff on public.ledger_journals;
create policy ledger_journals_staff on public.ledger_journals for select using (public.is_staff(auth.uid()));
drop policy if exists ledger_entries_staff on public.ledger_entries;
create policy ledger_entries_staff on public.ledger_entries for select using (public.is_staff(auth.uid()));
drop policy if exists ledger_accounts_admin on public.ledger_accounts;
create policy ledger_accounts_admin on public.ledger_accounts for all using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));
drop policy if exists ledger_journals_admin on public.ledger_journals;
create policy ledger_journals_admin on public.ledger_journals for insert with check (public.is_staff(auth.uid()));
drop policy if exists ledger_entries_admin on public.ledger_entries;
create policy ledger_entries_admin on public.ledger_entries for insert with check (public.is_staff(auth.uid()));

-- TELECOM
drop policy if exists telecom_providers_read on public.telecom_providers;
create policy telecom_providers_read on public.telecom_providers for select using (is_active = true or public.is_staff(auth.uid()));
drop policy if exists telecom_tx_select on public.telecom_transactions;
create policy telecom_tx_select on public.telecom_transactions for select using (user_id = auth.uid() or public.is_staff(auth.uid()));
drop policy if exists telecom_tx_insert on public.telecom_transactions;
create policy telecom_tx_insert on public.telecom_transactions for insert with check (user_id = auth.uid());
drop policy if exists telecom_providers_admin on public.telecom_providers;
create policy telecom_providers_admin on public.telecom_providers for all using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

-- PARTNERS / NOTIFICATIONS / SUPPORT / RISK / AUDIT / SETTINGS
drop policy if exists partners_staff on public.partners;
create policy partners_staff on public.partners for select using (public.is_staff(auth.uid()));
drop policy if exists partners_admin on public.partners;
create policy partners_admin on public.partners for all using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

drop policy if exists notif_select on public.notifications;
create policy notif_select on public.notifications for select using (user_id = auth.uid() or public.is_staff(auth.uid()));
drop policy if exists notif_update on public.notifications;
create policy notif_update on public.notifications for update using (user_id = auth.uid());
drop policy if exists notif_staff on public.notifications;
create policy notif_staff on public.notifications for insert with check (public.is_staff(auth.uid()) or user_id = auth.uid());

drop policy if exists tickets_select on public.support_tickets;
create policy tickets_select on public.support_tickets for select using (user_id = auth.uid() or public.is_staff(auth.uid()));
drop policy if exists tickets_insert on public.support_tickets;
create policy tickets_insert on public.support_tickets for insert with check (user_id = auth.uid());
drop policy if exists tickets_staff on public.support_tickets;
create policy tickets_staff on public.support_tickets for update using (public.is_staff(auth.uid()));

drop policy if exists risk_staff on public.risk_events;
create policy risk_staff on public.risk_events for select using (public.is_staff(auth.uid()));
drop policy if exists risk_staff_insert on public.risk_events;
create policy risk_staff_insert on public.risk_events for insert with check (public.is_staff(auth.uid()));

drop policy if exists audit_staff on public.audit_logs;
create policy audit_staff on public.audit_logs for select using (public.is_staff(auth.uid()));
drop policy if exists audit_insert on public.audit_logs;
create policy audit_insert on public.audit_logs for insert with check (public.is_staff(auth.uid()) or actor_id = auth.uid());

drop policy if exists settings_read on public.system_settings;
create policy settings_read on public.system_settings for select using (true);
drop policy if exists settings_admin on public.system_settings;
create policy settings_admin on public.system_settings for all using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

commit;
