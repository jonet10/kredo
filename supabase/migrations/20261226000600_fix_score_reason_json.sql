-- Correction du littéral JSON invalide dans compute_credit_score
begin;

create or replace function public.compute_credit_score(p_user_id uuid, p_amount integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_kyc kyc_status;
  v_limit public.credit_limits%rowtype;
  v_age integer;
  v_previous_loans integer := 0;
  v_repaid_loans integer := 0;
  v_late_payments integer := 0;
  v_defaults integer := 0;
  v_current_outstanding integer := 0;
  v_recent_apps integer := 0;
  v_fraud_signals integer := 0;
  v_income integer := 0;
  v_score integer := 60;
  v_level integer := 1;
  v_risk text := 'low';
  v_decision text := 'APPROVE';
  v_reasons jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then raise exception 'Authentification requise'; end if;
  if p_user_id <> auth.uid() and not public.is_staff(auth.uid()) then
    raise exception 'Acces interdit au score d''un autre utilisateur';
  end if;

  select status into v_kyc from public.identity_verifications where user_id = p_user_id order by created_at desc limit 1;
  select * into v_limit from public.credit_limits where user_id = p_user_id limit 1;
  select greatest(0, floor(extract(epoch from (now() - created_at)) / 86400)::integer) into v_age from public.profiles where id = p_user_id;

  select count(*),
         count(*) filter (where status = 'REPAID'),
         count(*) filter (where status in ('OVERDUE','DEFAULTED')),
         count(*) filter (where status = 'DEFAULTED'),
         coalesce(sum(outstanding_amount), 0)::integer
    into v_previous_loans, v_repaid_loans, v_late_payments, v_defaults, v_current_outstanding
  from public.loans where user_id = p_user_id;

  select count(*) into v_recent_apps from public.credit_applications
  where user_id = p_user_id and created_at > now() - interval '30 days';
  select count(*) into v_fraud_signals from public.risk_events
  where user_id = p_user_id and resolved_at is null and severity in ('high','critical');

  if v_kyc is distinct from 'approved' then
    v_decision := 'REJECT'; v_risk := 'high';
    v_reasons := v_reasons || '["KYC non approuve"]'::jsonb;
  end if;
  if coalesce(v_age, 0) < 7 then
    v_score := v_score - 20;
    v_reasons := v_reasons || '["Compte trop recent (< 7 jours)"]'::jsonb;
  end if;
  if v_limit.id is null then
    v_decision := 'REJECT'; v_risk := 'high';
    v_reasons := v_reasons || '["Aucune limite de credit configuree"]'::jsonb;
  elsif p_amount > v_limit.max_amount then
    v_decision := 'REJECT'; v_risk := 'high';
    v_reasons := v_reasons || jsonb_build_array(format('Montant superieur a la limite du niveau: %s HTG', v_limit.max_amount));
  end if;
  if v_current_outstanding > 0 then
    v_score := v_score - 15;
    v_reasons := v_reasons || '["Encours de credit existant"]'::jsonb;
  end if;
  if v_late_payments > 0 then
    v_score := v_score - (12 * least(v_late_payments, 3));
    v_reasons := v_reasons || jsonb_build_array(format('Retards de paiement: %s', v_late_payments));
  end if;
  if v_defaults > 0 then
    v_score := v_score - (30 * least(v_defaults, 2));
    v_risk := 'critical';
    v_reasons := v_reasons || jsonb_build_array(format('Defauts de paiement: %s', v_defaults));
  end if;
  if v_recent_apps > 3 then
    v_score := v_score - 15;
    v_reasons := v_reasons || '["Trop de demandes sur 30 jours"]'::jsonb;
  end if;
  if v_fraud_signals > 0 then
    v_decision := 'REJECT'; v_risk := 'critical';
    v_reasons := v_reasons || '["Signalements de risque non resolus"]'::jsonb;
  end if;
  if v_repaid_loans > 0 then
    v_score := v_score + 10;
    v_reasons := v_reasons || '["Remboursements anterieurs verifies"]'::jsonb;
  end if;

  v_score := greatest(0, least(100, v_score));
  v_level := coalesce(v_limit.level, 1);
  if v_defaults > 0 or v_score < 35 then v_decision := 'REJECT'; end if;
  if v_decision = 'APPROVE' then
    v_risk := case when v_score >= 75 then 'low' when v_score >= 50 then 'medium' else 'high' end;
  end if;

  return jsonb_build_object(
    'score', v_score, 'level', v_level, 'risk_level', v_risk,
    'recommended_decision', v_decision, 'reasons', v_reasons,
    'max_amount', coalesce(v_limit.max_amount, 0), 'model_version', '1.0',
    'factors', jsonb_build_object(
      'kyc', v_kyc, 'account_age_days', coalesce(v_age, 0),
      'previous_loans', v_previous_loans, 'repaid_loans', v_repaid_loans,
      'late_payments', v_late_payments, 'defaults', v_defaults,
      'current_outstanding', v_current_outstanding, 'recent_applications_30d', v_recent_apps,
      'fraud_signals', v_fraud_signals, 'declared_income', v_income
    )
  );
end;
$$;

revoke all on function public.compute_credit_score(uuid, integer) from public, anon;
grant execute on function public.compute_credit_score(uuid, integer) to authenticated, service_role;

commit;
