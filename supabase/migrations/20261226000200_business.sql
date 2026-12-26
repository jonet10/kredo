-- KREDO BUSINESS — entreprises, établissements, rôles métier, KYC entreprise, dossier financier,
-- produits de financement professionnel (sandbox strict, séparation personal/business).

begin;

-- =========================
-- 1. TABLES BUSINESS
-- =========================
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.profiles(id),
  created_by uuid references public.profiles(id),
  name text not null check (length(trim(name)) >= 2),
  registration_number text,
  tax_id text,
  sector text,
  business_type text,
  address text,
  city text,
  department text,
  phone text,
  email text,
  status text not null default 'pending' check (status in ('pending','active','suspended','rejected')),
  kyc_status kyc_status not null default 'pending',
  credit_limit_max integer not null default 0 check (credit_limit_max >= 0),
  outstanding_amount integer not null default 0 check (outstanding_amount >= 0),
  idempotency_key text unique,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_companies_owner on public.companies(owner_user_id);
create index if not exists idx_companies_status on public.companies(status);

create table if not exists public.company_establishments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  address text,
  city text,
  department text,
  is_headquarters boolean not null default false,
  status text not null default 'active' check (status in ('active','closed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_company_established_company on public.company_establishments(company_id);

create table if not exists public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner','manager','accountant','authorized_employee')),
  is_active boolean not null default true,
  invited_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(company_id, user_id)
);
create index if not exists idx_company_members_user on public.company_members(user_id);

create table if not exists public.company_kyc (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  status kyc_status not null default 'pending',
  document_type text not null check (document_type in ('registration_certificate','tax_id','trade_license','other')),
  document_number text not null check (length(document_number) >= 4),
  document_front_path text,
  beneficial_owner_name text not null,
  beneficial_owner_id text,
  submitted_by uuid references public.profiles(id),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  rejection_reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_company_kyc_company on public.company_kyc(company_id, created_at desc);

create table if not exists public.company_financials (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  fiscal_year integer not null default extract(year from now())::integer,
  monthly_revenue integer not null default 0 check (monthly_revenue >= 0),
  monthly_expenses integer not null default 0 check (monthly_expenses >= 0),
  inventory_value integer not null default 0 check (inventory_value >= 0),
  employees_count integer not null default 0 check (employees_count >= 0),
  declared_capacity integer not null default 0 check (declared_capacity >= 0),
  verified_by uuid references public.profiles(id),
  verified_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(company_id, fiscal_year)
);

-- =========================
-- 2. FK ADDITIVES VERS COMPANIES
-- =========================
do $$
declare
  v_sql text;
begin
  for v_sql in select unnest(array[
    'alter table public.credit_applications add constraint fk_apps_company foreign key (company_id) references public.companies(id) on delete set null',
    'alter table public.loans add constraint fk_loans_company foreign key (company_id) references public.companies(id) on delete set null',
    'alter table public.credit_scores add constraint fk_scores_company foreign key (company_id) references public.companies(id) on delete set null',
    'alter table public.wallets add constraint fk_wallets_company foreign key (company_id) references public.companies(id) on delete cascade',
    'alter table public.wallet_transactions add constraint fk_wtx_company foreign key (company_id) references public.companies(id) on delete set null',
    'alter table public.disputes add constraint fk_disputes_company foreign key (company_id) references public.companies(id) on delete set null',
    'alter table public.score_review_requests add constraint fk_srr_company foreign key (company_id) references public.companies(id) on delete set null',
    'alter table public.audit_logs add constraint fk_audit_company foreign key (company_id) references public.companies(id) on delete set null'
  ]) loop
    begin
      execute v_sql;
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

create index if not exists idx_credit_applications_company_idem
  on public.credit_applications(company_id, idempotency_key) where company_id is not null and idempotency_key is not null;

-- =========================
-- 3. RLS BUSINESS (moindre privilège : membre de l'entreprise ou staff)
-- =========================
create or replace function public.core_is_company_member(
  p_user_id uuid, p_company_id uuid, p_roles text[] default null
)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.company_members cm
    where cm.company_id = p_company_id and cm.user_id = p_user_id and cm.is_active = true
      and (p_roles is null or cm.role = any(p_roles))
  );
$$;

alter table public.companies enable row level security;

drop policy if exists companies_select on public.companies;
create policy companies_select on public.companies for select
  using (owner_user_id = auth.uid() or public.core_is_company_member(auth.uid(), id) or public.is_staff(auth.uid()));

alter table public.company_establishments enable row level security;

drop policy if exists company_est_select on public.company_establishments;
create policy company_est_select on public.company_establishments for select
  using (public.core_is_company_member(auth.uid(), company_id) or public.is_staff(auth.uid()));

alter table public.company_members enable row level security;

drop policy if exists company_members_select on public.company_members;
create policy company_members_select on public.company_members for select
  using (public.core_is_company_member(auth.uid(), company_id) or public.is_staff(auth.uid()));

alter table public.company_kyc enable row level security;

drop policy if exists company_kyc_select on public.company_kyc;
create policy company_kyc_select on public.company_kyc for select
  using (public.core_is_company_member(auth.uid(), company_id, array['owner','manager','accountant']) or public.is_staff(auth.uid()));

alter table public.company_financials enable row level security;

drop policy if exists company_fin_select on public.company_financials;
create policy company_fin_select on public.company_financials for select
  using (public.core_is_company_member(auth.uid(), company_id, array['owner','manager','accountant']) or public.is_staff(auth.uid()));

-- Extension de la visibilité client pour les données liées à une entreprise
drop policy if exists score_review_select on public.score_review_requests;
create policy score_review_select on public.score_review_requests for select
  using (user_id = auth.uid() or public.core_is_company_member(auth.uid(), company_id) or public.is_staff(auth.uid()));
drop policy if exists disputes_select on public.disputes;
create policy disputes_select on public.disputes for select
  using (user_id = auth.uid() or public.core_is_company_member(auth.uid(), company_id) or public.is_staff(auth.uid()));
drop policy if exists wtx_select on public.wallet_transactions;
create policy wtx_select on public.wallet_transactions for select
  using (user_id = auth.uid() or public.core_is_company_member(auth.uid(), company_id) or public.is_staff(auth.uid()));

-- =========================
-- 4. RPC BUSINESS
-- =========================
create or replace function public.core_create_company(
  p_name text, p_registration_number text, p_tax_id text, p_sector text,
  p_city text, p_department text, p_phone text, p_email text, p_idempotency_key text
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_company public.companies%rowtype;
  v_existing public.companies%rowtype;
begin
  if v_user is null then raise exception 'Authentification requise'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then raise exception 'Cle d''idempotence invalide'; end if;
  if p_name is null or length(trim(p_name)) < 2 then raise exception 'Raison sociale requise'; end if;

  select * into v_existing from public.companies where idempotency_key = p_idempotency_key limit 1;
  if found then
    return jsonb_build_object('idempotent', true, 'company_id', v_existing.id, 'status', v_existing.status);
  end if;

  insert into public.companies
    (owner_user_id, created_by, name, registration_number, tax_id, sector, city, department,
     phone, email, status, kyc_status, credit_limit_max, idempotency_key)
  values
    (v_user, v_user, trim(p_name), p_registration_number, p_tax_id, p_sector, p_city, p_department,
     p_phone, p_email, 'pending', 'pending', 0, p_idempotency_key)
  returning * into v_company;

  insert into public.company_members (company_id, user_id, role, invited_by)
  values (v_company.id, v_user, 'owner', v_user);

  -- Portefeuille de suivi distinct de l'espace personnel (non-custodial, adossé au compte 2100).
  insert into public.wallets (user_id, currency, company_id, wallet_type, ledger_account_code)
  values (v_user, 'HTG', v_company.id, 'business_tracking', '2100')
  on conflict do nothing;

  insert into public.notifications (user_id, channel, title, body, status, event_type, related_id)
  values (v_user, 'in_app', 'Profil entreprise cree',
    'Votre entreprise est en attente de verification KYC. Aucun financement reel n''est active.',
    'sent', 'company_created', v_company.id);

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, new_values, company_id)
  values (v_user, 'company.create', 'companies', v_company.id,
    jsonb_build_object('name', v_company.name, 'status', v_company.status), v_company.id);

  return jsonb_build_object('idempotent', false, 'company_id', v_company.id, 'status', v_company.status);
end;
$$;

create or replace function public.core_manage_company_member(
  p_company_id uuid, p_member_user_id uuid, p_role text, p_active boolean default true
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_company public.companies%rowtype;
  v_owners integer;
begin
  if v_actor is null then raise exception 'Authentification requise'; end if;
  if p_role not in ('owner','manager','accountant','authorized_employee') then raise exception 'Rôle invalide'; end if;
  select * into v_company from public.companies where id = p_company_id for update;
  if not found then raise exception 'Entreprise introuvable'; end if;
  if not (public.has_role(v_actor, 'admin') or public.core_is_company_member(v_actor, p_company_id, array['owner'])) then
    raise exception 'Permission insuffisante: seul le propriétaire peut gérer les membres';
  end if;

  select count(*) into v_owners from public.company_members
  where company_id = p_company_id and role = 'owner' and is_active = true;
  if p_role <> 'owner' or p_active = false then
    if p_member_user_id = v_company.owner_user_id or v_owners <= 1 then
      raise exception 'Impossible de retirer le dernier propriétaire';
    end if;
  end if;

  insert into public.company_members (company_id, user_id, role, is_active, invited_by)
  values (p_company_id, p_member_user_id, p_role, p_active, v_actor)
  on conflict (company_id, user_id) do update
    set role = excluded.role, is_active = excluded.is_active;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values, company_id)
  values (v_actor, 'company.member.manage', 'company_members', p_company_id,
    jsonb_build_object('user_id', p_member_user_id),
    jsonb_build_object('role', p_role, 'is_active', p_active), p_company_id);
  return jsonb_build_object('company_id', p_company_id, 'user_id', p_member_user_id, 'role', p_role, 'is_active', p_active);
end;
$$;

create or replace function public.core_submit_company_kyc(
  p_company_id uuid, p_document_type text, p_document_number text,
  p_beneficial_owner_name text, p_beneficial_owner_id text, p_notes text default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_kyc public.company_kyc%rowtype;
begin
  if v_actor is null then raise exception 'Authentification requise'; end if;
  if not public.core_is_company_member(v_actor, p_company_id, array['owner','manager']) then
    raise exception 'Permission insuffisante: propriétaire ou gestionnaire requis';
  end if;
  if p_beneficial_owner_name is null or length(trim(p_beneficial_owner_name)) < 3 then
    raise exception 'Identification du bénéficiaire effectif requise';
  end if;

  insert into public.company_kyc
    (company_id, status, document_type, document_number, beneficial_owner_name, beneficial_owner_id,
     submitted_by, metadata)
  values
    (p_company_id, 'submitted', p_document_type, p_document_number, trim(p_beneficial_owner_name),
     p_beneficial_owner_id, v_actor, jsonb_build_object('notes', p_notes, 'sandbox', true))
  returning * into v_kyc;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, new_values, company_id)
  values (v_actor, 'company.kyc.submit', 'company_kyc', v_kyc.id,
    jsonb_build_object('status', 'submitted', 'document_type', p_document_type), p_company_id);
  return jsonb_build_object('kyc_id', v_kyc.id, 'status', v_kyc.status);
end;
$$;

create or replace function public.core_review_company_kyc(
  p_kyc_id uuid, p_decision text, p_reason text, p_credit_limit_max integer default 0
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_kyc public.company_kyc%rowtype;
  v_status kyc_status;
  v_limit integer := greatest(0, coalesce(p_credit_limit_max, 0));
begin
  if v_actor is null or not public.has_permission(v_actor, 'kyc.review') then
    raise exception 'Permission insuffisante: kyc.review';
  end if;
  if p_decision not in ('APPROVE','REJECT') then raise exception 'Décision invalide'; end if;
  if p_reason is null or length(p_reason) < 5 then raise exception 'Motif requis (>=5 caracteres)'; end if;
  if v_limit > 500000 then raise exception 'Limite hors plage autorisée en sandbox'; end if;

  select * into v_kyc from public.company_kyc where id = p_kyc_id for update;
  if not found then raise exception 'Dossier KYC introuvable'; end if;
  if v_kyc.status not in ('submitted','under_review') then raise exception 'Dossier déjà traité'; end if;

  v_status := case when p_decision = 'APPROVE' then 'approved'::kyc_status else 'rejected'::kyc_status end;
  update public.company_kyc
  set status = v_status, reviewed_by = v_actor, reviewed_at = now(), rejection_reason = p_reason, updated_at = now()
  where id = p_kyc_id;

  update public.companies
  set kyc_status = v_status,
      status = case when p_decision = 'APPROVE' then 'active'::text else 'rejected'::text end,
      credit_limit_max = case when p_decision = 'APPROVE' then v_limit else 0 end,
      updated_at = now()
  where id = v_kyc.company_id;

  insert into public.notifications (user_id, channel, title, body, status, event_type, related_id)
  values (v_kyc.submitted_by, 'in_app',
    case when p_decision = 'APPROVE' then 'Entreprise vérifiée' else 'Dossier entreprise refusé' end,
    case when p_decision = 'APPROVE' then 'Le profil entreprise est approuvé en mode sandbox.' else p_reason end,
    'sent', 'company_kyc_reviewed', v_kyc.company_id);

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values, company_id)
  values (v_actor, 'company.kyc.review', 'company_kyc', v_kyc.id,
    jsonb_build_object('status', v_kyc.status),
    jsonb_build_object('status', v_status, 'reason', p_reason, 'credit_limit_max', v_limit), v_kyc.company_id);

  return jsonb_build_object('kyc_id', v_kyc.id, 'status', v_status, 'company_id', v_kyc.company_id, 'credit_limit_max', v_limit);
end;
$$;

create or replace function public.core_upsert_company_financials(
  p_company_id uuid, p_monthly_revenue integer, p_monthly_expenses integer,
  p_inventory_value integer, p_employees_count integer, p_declared_capacity integer, p_notes text default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_row public.company_financials%rowtype;
begin
  if v_actor is null or not public.core_is_company_member(v_actor, p_company_id, array['owner','manager','accountant']) then
    raise exception 'Permission insuffisante: propriétaire, gestionnaire ou comptable requis';
  end if;
  if least(p_monthly_revenue, p_monthly_expenses, p_inventory_value, p_employees_count, p_declared_capacity) < 0 then
    raise exception 'Valeurs financières invalides';
  end if;

  insert into public.company_financials
    (company_id, monthly_revenue, monthly_expenses, inventory_value, employees_count, declared_capacity, notes)
  values (p_company_id, p_monthly_revenue, p_monthly_expenses, p_inventory_value,
          p_employees_count, p_declared_capacity, p_notes)
  on conflict (company_id, fiscal_year) do update
    set monthly_revenue = excluded.monthly_revenue,
        monthly_expenses = excluded.monthly_expenses,
        inventory_value = excluded.inventory_value,
        employees_count = excluded.employees_count,
        declared_capacity = excluded.declared_capacity,
        notes = excluded.notes,
        updated_at = now()
  returning * into v_row;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, new_values, company_id)
  values (v_actor, 'company.financials.upsert', 'company_financials', v_row.id,
    jsonb_build_object('monthly_revenue', p_monthly_revenue, 'declared_capacity', p_declared_capacity), p_company_id);
  return jsonb_build_object('financials_id', v_row.id, 'company_id', p_company_id);
end;
$$;

-- Demo/placeholder: référence de calcul de score business (>= 1.0), définie dans migration 3.

commit;
