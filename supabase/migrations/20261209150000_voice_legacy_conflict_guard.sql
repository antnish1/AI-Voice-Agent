-- Replaces the vehicle-aware voice reservation RPC without altering historical
-- appointment rows. Any legacy conflict must be confirmed by the caller.
create or replace function public.frontvox_reserve_vehicle_appointment(
 p_dealership_id uuid,p_created_by uuid,p_customer_name text,p_mobile text,
 p_slot_at timestamptz,p_kind text,p_pickup_address text,p_drop_address text,
 p_notes text,p_request_key text,p_vehicle_registration text,
 p_allow_separate boolean default false
)
returns table(appointment_id uuid,booking_reference text,appointment_status text,duplicate_request boolean)
language plpgsql security definer set search_path='' as $$
declare v_reg text;v_old public.crm_appointments%rowtype;v_created record;
begin
 v_reg:=upper(regexp_replace(coalesce(p_vehicle_registration,''),'[^A-Za-z0-9]','','g'));
 if v_reg !~ '^[A-Z0-9]{5,20}$' then
  raise exception 'VEHICLE_REGISTRATION_REQUIRED';
 end if;
 if not exists(select 1 from public.memberships m where m.user_id=p_created_by
   and m.dealership_id=p_dealership_id and m.role in ('super_admin','dealership_manager')) then
  raise exception 'UNAUTHORIZED_BOOKING_ACTOR';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_dealership_id::text||':'||v_reg,0));
 select * into v_old from public.crm_appointments a
  where a.dealership_id=p_dealership_id and a.booking_request_key=p_request_key limit 1;
 if found then
  if v_old.status<>'confirmed' or v_old.vehicle_registration_number is distinct from v_reg
   or v_old.appointment_at is distinct from p_slot_at then
    raise exception 'BOOKING_REQUEST_CONFLICT';
  end if;
  return query select v_old.id,v_old.booking_reference,v_old.status,true;
  return;
 end if;
 if not p_allow_separate and exists(
   select 1 from public.crm_appointments a
   where a.dealership_id=p_dealership_id and a.vehicle_registration_number=v_reg
    and a.status='confirmed' and a.appointment_at>=now()-interval '12 hours'
 ) then raise exception 'VEHICLE_ACTIVE_BOOKING_EXISTS'; end if;
 -- A previous pre-registration CRM appointment must not be ignored merely
 -- because the manually controlled caller name changed. Same dealership,
 -- phone and exact appointment time is a possible conflict; so is the same
 -- normalized pickup address at another future time. Clarify first.
 if not p_allow_separate and exists(
   select 1 from public.crm_appointments a
   where a.dealership_id=p_dealership_id
     and a.mobile=p_mobile and a.vehicle_registration_number is null
     and a.status='confirmed' and a.appointment_at>=now()-interval '12 hours'
     and (a.appointment_at=p_slot_at or (
       p_kind='pickup' and p_pickup_address is not null and a.pickup_address is not null
       and upper(regexp_replace(a.pickup_address,'[^A-Za-z0-9]','','g')) =
           upper(regexp_replace(p_pickup_address,'[^A-Za-z0-9]','','g'))
     ))
 ) then raise exception 'POSSIBLE_LEGACY_BOOKING'; end if;
 select * into v_created from public.frontier_reserve_appointment(
  p_dealership_id,p_created_by,p_customer_name,p_mobile,p_slot_at,p_kind,
  p_pickup_address,p_drop_address,p_notes,p_request_key,'voice_agent');
 if v_created.appointment_id is null then raise exception 'BOOKING_UNAVAILABLE'; end if;
 update public.crm_appointments a set vehicle_registration_number=v_reg,
    separate_service_authorized=p_allow_separate
  where a.id=v_created.appointment_id and a.dealership_id=p_dealership_id;
 return query select v_created.appointment_id,v_created.booking_reference,
                     v_created.appointment_status,v_created.duplicate_request;
end $$;


revoke all on function public.frontvox_reserve_vehicle_appointment(
 uuid,uuid,text,text,timestamptz,text,text,text,text,text,text,boolean)
 from public,anon,authenticated;
grant execute on function public.frontvox_reserve_vehicle_appointment(
 uuid,uuid,text,text,timestamptz,text,text,text,text,text,text,boolean)
 to service_role;