-- Pre-dial eligibility for routine service booking reminders.
-- Operational pickup updates, explicit customer callbacks, and service-status
-- communications remain eligible unless a separate phone-level opt-out applies.
create or replace function public.frontvox_outreach_eligibility_v96(
 p_dealership_id uuid,p_mobile text,p_vehicle_registration text,p_purpose text
)
returns table(eligible boolean,reason text)
language plpgsql security definer set search_path='' as $$
declare v_reg text; v_reason text;
begin
 if p_mobile is null or p_mobile !~ '^[+]?[1-9][0-9]{7,14}$'
 or p_purpose not in ('new_booking_reminder','pickup_update','service_status_update','customer_requested_callback')
 then raise exception 'INVALID_OUTREACH_INPUT';end if;
 v_reg=nullif(upper(regexp_replace(coalesce(p_vehicle_registration,''),'[^A-Za-z0-9]','','g')),'');
 if exists(select 1 from public.crm_contact_suppressions s where s.dealership_id=p_dealership_id and s.mobile=p_mobile) then
  return query select false,'contact_opt_out'::text;return;
 end if;
 if p_purpose<>'new_booking_reminder' then
  return query select true,'operational_communication'::text;return;
 end if;
 -- An unverified registration must not be presumed to match phone-only records.
 if v_reg is null then
   return query select true,'vehicle_unverified_pre_booking_check_required'::text;return;
 end if;
 if exists(select 1 from public.crm_vehicle_outreach_suppressions s where s.dealership_id=p_dealership_id and s.mobile=p_mobile and
  upper(regexp_replace(coalesce(s.registration_number,''),'[^A-Za-z0-9]','','g'))=v_reg) then
  return query select false,'vehicle_outreach_suppressed'::text;return;
 end if;
 if exists(select 1 from public.crm_appointments a where a.dealership_id=p_dealership_id and a.mobile=p_mobile
   and upper(regexp_replace(coalesce(a.vehicle_registration_number,''),'[^A-Za-z0-9]','','g'))=v_reg
   and a.status in ('pending','confirmed') and a.appointment_at > now()-interval '12 hours') then
  return query select false,'existing_vehicle_booking'::text;return;
 end if;
 if exists(select 1 from public.crm_service_complaints c where c.dealership_id=p_dealership_id and c.mobile=p_mobile
   and c.vehicle_registration_number=v_reg and c.status in ('open','in_review')) then
  return query select false,'open_vehicle_complaint'::text;return;
 end if;
 return query select true,'eligible_routine_reminder'::text;
end $$;
revoke all on function public.frontvox_outreach_eligibility_v96(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.frontvox_outreach_eligibility_v96(uuid,text,text,text) to service_role;

-- Fail closed for NEW routine-reminder snapshot creation if it still contains
-- a suppressed recipient. No mutation to immutable payload or payload hash.
-- The launch caller must filter the blocked recipients and rebuild its snapshot.
create or replace function public.frontvox_guard_routine_reminder_snapshot_v96()
returns trigger language plpgsql security definer set search_path='' as $$
declare recipient jsonb; phone text;reg text;purpose text;test record;
begin
 if jsonb_typeof(new.payload)<>'array' then return new;end if;
 for recipient in select value from jsonb_array_elements(new.payload)
 loop
  phone=coalesce(nullif(recipient#>>'{user_phone_number}',''),recipient#>>'{app_variables,customer_phone}','');
  reg=coalesce(recipient#>>'{app_variables,vehicle_registration_number}','');
  -- Existing follow-up calls are explicitly operational, not new booking reminders.
  if upper(coalesce(recipient#>>'{app_variables,callback_is_followup}','FALSE'))='TRUE' then continue; end if;
  purpose=coalesce(nullif(recipient#>>'{app_variables,voice_call_purpose}',''),'new_booking_reminder');
  if purpose not in ('new_booking_reminder','pickup_update','service_status_update','customer_requested_callback') then
    purpose='new_booking_reminder'; end if;
  if length(phone)<8 then continue;end if;
  select * into test from public.frontvox_outreach_eligibility_v96(new.dealership_id,phone,reg,purpose);
  if not test.eligible then
    raise exception 'ROUTINE_REMINDER_SUPPRESSED: % — remove the ineligible recipient and rebuild campaign snapshot',test.reason;
  end if;
 end loop;
 return new;
end $$;
revoke all on function public.frontvox_guard_routine_reminder_snapshot_v96() from public,anon,authenticated;
drop trigger if exists frontvox_routine_reminder_snapshot_gate_v96 on public.voice_campaign_input_snapshots;
create trigger frontvox_routine_reminder_snapshot_gate_v96
before insert on public.voice_campaign_input_snapshots
for each row execute function public.frontvox_guard_routine_reminder_snapshot_v96();
