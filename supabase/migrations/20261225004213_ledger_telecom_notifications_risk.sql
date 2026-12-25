-- Ledger, telecom, partners, notifications, audit, system settings

begin;

-- =========================
-- LEDGER (double-entry)
-- =========================
create table if not exists public.ledger_accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  type ledger_account_type not null,
  currency text not null default 'HTG' check (currency='HTG'),
  is_system boolean not null default true,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.ledger_journals (
  id uuid primary key default gen_random_uuid(),
  journal_no bigserial unique,
  entry_date date not null default current_date,
  description text not null,
  source_type text, -- loan, disbursement, repayment, adjustment
  source_id uuid,
  idempotency_key text unique,
  posted_by uuid references public.profiles(id),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_ledger_journals_source on public.ledger_journals(source_type, source_id);

create table if not exists public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references public.ledger_journals(id) on delete restrict,
  account_id uuid not null references public.ledger_accounts(id),
  debit integer not null default 0 check (debit >= 0),
  credit integer not null default 0 check (credit >= 0),
  currency text not null default 'HTG' check (currency='HTG'),
  memo text,
  created_at timestamptz not null default now(),
  constraint ledger_entries_debit_credit_chk check ((debit = 0 and credit > 0) or (credit = 0 and debit > 0))
);
create index if not exists idx_ledger_entries_journal on public.ledger_entries(journal_id);
create index if not exists idx_ledger_entries_account on public.ledger_entries(account_id);

-- Prevent mutation of ledger entries (immutable financial records)
create or replace function public.prevent_ledger_mutation()
returns trigger language plpgsql as $$
begin
  raise exception 'Ledger entries are immutable. Use a reversal/correction journal.';
end;
$$;

drop trigger if exists trg_ledger_entries_no_update on public.ledger_entries;
create trigger trg_ledger_entries_no_update
before update or delete on public.ledger_entries
for each row execute function public.prevent_ledger_mutation();

drop trigger if exists trg_ledger_journals_no_update on public.ledger_journals;
create trigger trg_ledger_journals_no_update
before update or delete on public.ledger_journals
for each row execute function public.prevent_ledger_mutation();

-- Validate journal is balanced
create or replace function public.assert_journal_balanced(p_journal_id uuid)
returns void language plpgsql as $$
declare
  v_debit bigint;
  v_credit bigint;
begin
  select coalesce(sum(debit),0), coalesce(sum(credit),0)
    into v_debit, v_credit
  from public.ledger_entries
  where journal_id = p_journal_id;
  if v_debit <> v_credit then
    raise exception 'Journal % is not balanced: debit=%, credit=%', p_journal_id, v_debit, v_credit;
  end if;
  if v_debit = 0 then
    raise exception 'Journal % is empty', p_journal_id;
  end if;
end;
$$;

-- =========================
-- TELECOM
-- =========================
create table if not exists public.telecom_providers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique, -- digicel, natcom, sandbox
  name text not null,
  is_active boolean not null default false,
  is_sandbox boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.telecom_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider_id uuid references public.telecom_providers(id),
  phone_number text not null,
  operator text not null,
  product_type text not null check (product_type in ('airtime','data_bundle')),
  amount integer not null check (amount > 0),
  fee_amount integer not null default 0 check (fee_amount >= 0),
  total_due integer not null check (total_due >= amount),
  currency text not null default 'HTG' check (currency='HTG'),
  status payment_status not null default 'pending',
  reference text unique,
  external_reference text,
  idempotency_key text unique,
  delivered_at timestamptz,
  failure_reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_telecom_tx_user on public.telecom_transactions(user_id, created_at desc);

-- =========================
-- PARTNERS / NOTIFICATIONS / SUPPORT / RISK / AUDIT / SETTINGS
-- =========================
create table if not exists public.partners (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  type text not null check (type in ('mfi','bank','merchant','telecom','investor','other')),
  contact_email text,
  contact_phone text,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  channel notification_channel not null default 'in_app',
  title text not null,
  body text not null,
  status notification_status not null default 'queued',
  event_type text,
  related_id uuid,
  read_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_notifications_user on public.notifications(user_id, created_at desc);

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
  assigned_to uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.risk_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  loan_id uuid references public.loans(id) on delete set null,
  application_id uuid references public.credit_applications(id) on delete set null,
  event_type text not null,
  severity risk_level not null default 'medium',
  message text not null,
  details jsonb not null default '{}'::jsonb,
  resolved_at timestamptz,
  resolved_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists idx_risk_events_user on public.risk_events(user_id, created_at desc);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  old_values jsonb,
  new_values jsonb,
  ip_address text,
  user_agent text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_audit_logs_actor on public.audit_logs(actor_id, created_at desc);
create index if not exists idx_audit_logs_entity on public.audit_logs(entity_type, entity_id);

create table if not exists public.system_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

commit;
