-- KREDO MVP initial schema
-- Currency: HTG (integer amounts, minor unit = gourde)
-- NOTE: No real money movement. Sandbox/demo by default.

begin;

create extension if not exists pgcrypto;
create extension if not exists citext;

-- =========================
-- ENUMS
-- =========================
do $$ begin
  create type user_status as enum ('active','suspended','pending_verification');
exception when duplicate_object then null; end $$;

do $$ begin
  create type kyc_status as enum ('pending','submitted','under_review','approved','rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type loan_status as enum (
    'DRAFT','SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED','ACCEPTED',
    'DISBURSEMENT_PENDING','DISBURSED','ACTIVE','PARTIALLY_REPAID','OVERDUE','DEFAULTED','REPAID','CANCELLED'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type application_status as enum ('draft','submitted','under_review','approved','rejected','cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type payment_status as enum ('pending','processing','succeeded','failed','cancelled','reconciled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type disbursement_status as enum ('pending','processing','succeeded','failed','cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type transaction_direction as enum ('credit','debit');
exception when duplicate_object then null; end $$;

do $$ begin
  create type risk_level as enum ('low','medium','high','critical');
exception when duplicate_object then null; end $$;

do $$ begin
  create type notification_channel as enum ('in_app','email','sms','whatsapp');
exception when duplicate_object then null; end $$;

do $$ begin
  create type notification_status as enum ('queued','sent','read','failed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type schedule_status as enum ('pending','partially_paid','paid','overdue','waived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type ledger_account_type as enum ('asset','liability','equity','income','expense');
exception when duplicate_object then null; end $$;

-- =========================
-- CORE / ACCESS
-- =========================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  email citext,
  language text not null default 'fr' check (language in ('fr','ht','en')),
  status user_status not null default 'active',
  date_of_birth date,
  national_id text,
  address text,
  city text,
  department text,
  occupation text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.permissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique, -- e.g. loans.read
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.role_permissions (
  role_id uuid not null references public.user_roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table if not exists public.user_role_assignments (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id uuid not null references public.user_roles(id) on delete cascade,
  assigned_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (user_id, role_id)
);

create table if not exists public.identity_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  status kyc_status not null default 'pending',
  document_type text,
  document_number text,
  document_front_path text,
  document_back_path text,
  selfie_path text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id),
  rejection_reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_identity_verifications_user on public.identity_verifications(user_id);
create index if not exists idx_identity_verifications_status on public.identity_verifications(status);

-- =========================
-- CREDIT PRODUCTS / APPLICATIONS / LOANS
-- =========================
create table if not exists public.credit_products (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  product_type text not null default 'emergency' check (product_type in ('emergency','commercial','telecom')),
  currency text not null default 'HTG' check (currency = 'HTG'),
  min_amount integer not null check (min_amount > 0),
  max_amount integer not null check (max_amount >= min_amount),
  min_term_days integer not null check (min_term_days > 0),
  max_term_days integer not null check (max_term_days >= min_term_days),
  fee_type text not null default 'flat' check (fee_type in ('flat','percent')),
  fee_value integer not null default 0 check (fee_value >= 0), -- flat HTG or percent (e.g. 10)
  penalty_type text not null default 'flat' check (penalty_type in ('flat','percent','none')),
  penalty_value integer not null default 0 check (penalty_value >= 0),
  is_active boolean not null default true,
  requires_kyc boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.credit_limits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  currency text not null default 'HTG' check (currency='HTG'),
  level integer not null default 1 check (level >= 1),
  max_amount integer not null default 500 check (max_amount >= 0),
  available_amount integer not null default 500 check (available_amount >= 0),
  outstanding_amount integer not null default 0 check (outstanding_amount >= 0),
  reason text,
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, currency)
);
create index if not exists idx_credit_limits_user on public.credit_limits(user_id);

create table if not exists public.credit_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  score integer not null check (score between 0 and 100),
  level integer not null default 1,
  risk_level risk_level not null default 'medium',
  recommended_decision text not null check (recommended_decision in ('APPROVE','REVIEW','REJECT')),
  reasons jsonb not null default '[]'::jsonb,
  factors jsonb not null default '{}'::jsonb,
  calculated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists idx_credit_scores_user on public.credit_scores(user_id, calculated_at desc);

create table if not exists public.credit_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.credit_products(id),
  amount integer not null check (amount > 0),
  term_days integer not null check (term_days > 0),
  purpose text,
  status application_status not null default 'draft',
  fee_amount integer not null default 0 check (fee_amount >= 0),
  total_repayable integer not null default 0 check (total_repayable >= 0),
  currency text not null default 'HTG' check (currency='HTG'),
  eligibility jsonb not null default '{}'::jsonb,
  decision_reason text,
  reviewed_by uuid references public.profiles(id),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_credit_applications_user on public.credit_applications(user_id, created_at desc);
create index if not exists idx_credit_applications_status on public.credit_applications(status);

create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  application_id uuid unique references public.credit_applications(id) on delete set null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.credit_products(id),
  principal_amount integer not null check (principal_amount > 0),
  fee_amount integer not null default 0 check (fee_amount >= 0),
  penalty_amount integer not null default 0 check (penalty_amount >= 0),
  total_due integer not null check (total_due >= principal_amount),
  total_paid integer not null default 0 check (total_paid >= 0),
  outstanding_amount integer not null check (outstanding_amount >= 0),
  currency text not null default 'HTG' check (currency='HTG'),
  term_days integer not null check (term_days > 0),
  status loan_status not null default 'DRAFT',
  due_date date,
  approved_at timestamptz,
  accepted_at timestamptz,
  disbursed_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_loans_user on public.loans(user_id, created_at desc);
create index if not exists idx_loans_status on public.loans(status);

create table if not exists public.loan_schedules (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.loans(id) on delete cascade,
  installment_no integer not null check (installment_no > 0),
  due_date date not null,
  principal_due integer not null default 0 check (principal_due >= 0),
  fee_due integer not null default 0 check (fee_due >= 0),
  penalty_due integer not null default 0 check (penalty_due >= 0),
  total_due integer not null check (total_due >= 0),
  amount_paid integer not null default 0 check (amount_paid >= 0),
  status schedule_status not null default 'pending',
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(loan_id, installment_no)
);
create index if not exists idx_loan_schedules_loan on public.loan_schedules(loan_id);
create index if not exists idx_loan_schedules_due on public.loan_schedules(due_date);

-- =========================
-- PAYMENTS / DISBURSEMENTS / WALLET
-- =========================
create table if not exists public.payment_providers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique, -- moncash, natcash, bank, sandbox
  name text not null,
  type text not null check (type in ('mobile_money','bank','cash','internal','sandbox')),
  is_active boolean not null default false,
  is_sandbox boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.disbursements (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.loans(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider_id uuid references public.payment_providers(id),
  amount integer not null check (amount > 0),
  currency text not null default 'HTG' check (currency='HTG'),
  status disbursement_status not null default 'pending',
  reference text unique,
  external_reference text,
  idempotency_key text unique,
  initiated_by uuid references public.profiles(id),
  processed_at timestamptz,
  failure_reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_disbursements_loan on public.disbursements(loan_id);
create index if not exists idx_disbursements_user on public.disbursements(user_id);

create table if not exists public.loan_payments (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.loans(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  schedule_id uuid references public.loan_schedules(id) on delete set null,
  provider_id uuid references public.payment_providers(id),
  amount integer not null check (amount > 0),
  currency text not null default 'HTG' check (currency='HTG'),
  status payment_status not null default 'pending',
  reference text unique,
  external_reference text,
  idempotency_key text unique,
  received_at timestamptz,
  reconciled_at timestamptz,
  failure_reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_loan_payments_loan on public.loan_payments(loan_id);
create index if not exists idx_loan_payments_user on public.loan_payments(user_id);

create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider_id uuid references public.payment_providers(id),
  loan_id uuid references public.loans(id) on delete set null,
  loan_payment_id uuid references public.loan_payments(id) on delete set null,
  disbursement_id uuid references public.disbursements(id) on delete set null,
  direction transaction_direction not null,
  amount integer not null check (amount > 0),
  currency text not null default 'HTG' check (currency='HTG'),
  status payment_status not null default 'pending',
  reference text unique,
  external_reference text,
  idempotency_key text unique,
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_payment_transactions_user on public.payment_transactions(user_id, occurred_at desc);

create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  currency text not null default 'HTG' check (currency='HTG'),
  -- Internal tracking only. NOT custodial funds unless regulated/authorized.
  available_balance integer not null default 0 check (available_balance >= 0),
  pending_balance integer not null default 0 check (pending_balance >= 0),
  borrowed_balance integer not null default 0 check (borrowed_balance >= 0),
  repaid_balance integer not null default 0 check (repaid_balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references public.wallets(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null, -- loan_disbursement, repayment, adjustment, fee
  direction transaction_direction not null,
  amount integer not null check (amount > 0),
  balance_after integer,
  reference text,
  related_loan_id uuid references public.loans(id) on delete set null,
  related_payment_id uuid references public.loan_payments(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_wallet_transactions_wallet on public.wallet_transactions(wallet_id, created_at desc);

commit;
