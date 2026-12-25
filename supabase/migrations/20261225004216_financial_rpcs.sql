-- Server-side atomic financial primitives (PostgreSQL / Supabase RPC)

begin;

-- Post a balanced, idempotent double-entry journal.
-- Usage: select public.post_ledger_journal(jsonb_build_object(...));
create or replace function public.post_ledger_journal(p_payload jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_key text := p_payload->>'idempotency_key';
  v_desc text := p_payload->>'description';
  v_source_type text := p_payload->>'source_type';
  v_source_id uuid := nullif(p_payload->>'source_id','')::uuid;
  v_lines jsonb := p_payload->'lines';
  v_journal_id uuid;
  v_line jsonb;
  v_account_id uuid;
  v_debit integer;
  v_credit integer;
  v_total_debit bigint := 0;
  v_total_credit bigint := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;
  if not public.is_staff(auth.uid()) then
    raise exception 'Permission insuffisante: ledger.post';
  end if;
  if v_key is null or length(v_key) < 8 then
    raise exception 'Cle d''idempotence invalide';
  end if;
  select id into v_journal_id from public.ledger_journals where idempotency_key = v_key;
  if v_journal_id is not null then
    return v_journal_id;
  end if;

  if v_lines is null or jsonb_array_length(v_lines) < 2 then
    raise exception 'Journal invalide: au moins 2 lignes requises';
  end if;

  for v_line in select * from jsonb_array_elements(v_lines) loop
    v_debit := coalesce((v_line->>'debit')::integer, 0);
    v_credit := coalesce((v_line->>'credit')::integer, 0);
    if v_debit < 0 or v_credit < 0 or not ((v_debit = 0 and v_credit > 0) or (v_credit = 0 and v_debit > 0)) then
      raise exception 'Ligne de journal invalide';
    end if;
    select id into v_account_id from public.ledger_accounts where code = v_line->>'account' and is_active = true;
    if v_account_id is null then
      raise exception 'Compte comptable inconnu ou inactif: %', v_line->>'account';
    end if;
    v_total_debit := v_total_debit + v_debit;
    v_total_credit := v_total_credit + v_credit;
  end loop;

  if v_total_debit <> v_total_credit or v_total_debit <= 0 then
    raise exception 'Journal non equilibre: debit=%, credit=%', v_total_debit, v_total_credit;
  end if;

  insert into public.ledger_journals (description, source_type, source_id, idempotency_key, posted_by)
  values (v_desc, v_source_type, v_source_id, v_key, auth.uid())
  returning id into v_journal_id;

  for v_line in select * from jsonb_array_elements(v_lines) loop
    select id into v_account_id from public.ledger_accounts where code = v_line->>'account';
    insert into public.ledger_entries (journal_id, account_id, debit, credit, memo)
    values (v_journal_id, v_account_id, coalesce((v_line->>'debit')::integer,0), coalesce((v_line->>'credit')::integer,0), v_line->>'memo');
  end loop;

  perform public.assert_journal_balanced(v_journal_id);
  return v_journal_id;
end;
$$;

-- Controlled loan status transition
create or replace function public.transition_loan_status(p_loan_id uuid, p_to loan_status, p_reason text default null)
returns loan_status language plpgsql security definer set search_path = public as $$
declare
  v_from loan_status;
  v_allowed boolean;
begin
  if not public.is_staff(auth.uid()) then
    raise exception 'Permission insuffisante: loans.transition';
  end if;
  select status into v_from from public.loans where id = p_loan_id for update;
  if v_from is null then raise exception 'Pret introuvable'; end if;

  select case
    when v_from = 'DRAFT' then p_to in ('SUBMITTED','CANCELLED')
    when v_from = 'SUBMITTED' then p_to in ('UNDER_REVIEW','APPROVED','REJECTED','CANCELLED')
    when v_from = 'UNDER_REVIEW' then p_to in ('APPROVED','REJECTED','CANCELLED')
    when v_from = 'APPROVED' then p_to in ('ACCEPTED','CANCELLED')
    when v_from = 'ACCEPTED' then p_to in ('DISBURSEMENT_PENDING','CANCELLED')
    when v_from = 'DISBURSEMENT_PENDING' then p_to in ('DISBURSED','CANCELLED')
    when v_from = 'DISBURSED' then p_to = 'ACTIVE'
    when v_from = 'ACTIVE' then p_to in ('PARTIALLY_REPAID','OVERDUE','REPAID','DEFAULTED')
    when v_from = 'PARTIALLY_REPAID' then p_to in ('PARTIALLY_REPAID','OVERDUE','REPAID','DEFAULTED')
    when v_from = 'OVERDUE' then p_to in ('PARTIALLY_REPAID','REPAID','DEFAULTED')
    when v_from = 'DEFAULTED' then p_to in ('PARTIALLY_REPAID','REPAID')
    else false
  end into v_allowed;

  if not v_allowed then
    raise exception 'Transition de statut interdite: % -> %', v_from, p_to;
  end if;

  update public.loans
  set status = p_to, updated_at = now(),
      approved_at = case when p_to = 'APPROVED' then now() else approved_at end,
      accepted_at = case when p_to = 'ACCEPTED' then now() else accepted_at end,
      disbursed_at = case when p_to = 'DISBURSED' then now() else disbursed_at end,
      closed_at = case when p_to in ('REPAID','CANCELLED','DEFAULTED') then now() else closed_at end
  where id = p_loan_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, new_values)
  values (auth.uid(), 'loan.status_transition', 'loans', p_loan_id, jsonb_build_object('from', v_from, 'to', p_to, 'reason', p_reason));

  return p_to;
end;
$$;

commit;
