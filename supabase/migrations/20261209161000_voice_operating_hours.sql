-- Frontier MG Noida business hours are an authoritative voice booking constraint.
-- Apply inside both RPCs so bypassing the API cannot create out-of-hours voice bookings.
-- Existing appointments remain untouched; capacity remains unlimited inside permitted hours.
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
 -- Fixed MG Noida working hours; capacity stays unlimited within hours.
 if p_slot_at is null or p_slot_at<=now() then raise exception 'INVALID_BOOKING_TIME'; end if;
 if p_kind not in ('pickup','service') then raise exception 'INVALID_BOOKING_KIND'; end if;
 if (p_slot_at at time zone 'Asia/Kolkata')::time <
    (case when p_kind='pickup' then '08:00:00' else '09:00:00' end)::time
    or (p_slot_at at time zone 'Asia/Kolkata')::time > '18:00:00'::time
 then raise exception 'OUTSIDE_OPERATING_HOURS'; end if;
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



create or replace function public.frontvox_reschedule_vehicle_appointment(
 p_dealership_id uuid,p_created_by uuid,p_booking_reference text,
 p_mobile text,p_vehicle_registration text,p_slot_at timestamptz,
 p_pickup_address text,p_drop_address text,p_notes text,p_request_key text
)
returns table(appointment_id uuid,booking_reference text,appointment_status text,unchanged boolean)
language plpgsql security definer set search_path='' as $$
declare v_reg text;v_row public.crm_appointments%rowtype;
begin
 v_reg:=upper(regexp_replace(coalesce(p_vehicle_registration,''),'[^A-Za-z0-9]','','g'));
 if v_reg !~ '^[A-Z0-9]{5,20}$' or p_slot_at is null or p_slot_at<=now()
  or p_booking_reference is null or length(p_booking_reference)>30
  or p_request_key is null or length(p_request_key) not between 12 and 128
  then raise exception 'INVALID_RESCHEDULE_INPUT'; end if;
 if not exists(select 1 from public.memberships m where m.user_id=p_created_by
  and m.dealership_id=p_dealership_id and m.role in ('super_admin','dealership_manager')) then
  raise exception 'UNAUTHORIZED_BOOKING_ACTOR'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_dealership_id::text||':'||v_reg,0));
 select * into v_row from public.crm_appointments a
  where a.dealership_id=p_dealership_id and a.booking_reference=p_booking_reference
  for update;
 if not found or v_row.status<>'confirmed' or v_row.appointment_at<=now()
  or v_row.mobile<>p_mobile or
  (v_row.vehicle_registration_number is not null
    and v_row.vehicle_registration_number<>v_reg) then
   raise exception 'RESCHEDULE_BOOKING_NOT_FOUND_OR_MISMATCH'; end if;
 if (p_slot_at at time zone 'Asia/Kolkata')::time <
       (case when v_row.pickup_address is null then '09:00:00' else '08:00:00' end)::time
    or (p_slot_at at time zone 'Asia/Kolkata')::time > '18:00:00'::time
 then raise exception 'OUTSIDE_OPERATING_HOURS'; end if;
 if v_row.vehicle_registration_number is null then
  -- A legacy row requires explicit existing booking reference plus phone.
  -- Only one legacy booking may be linked to this vehicle at a time.
  if exists(select 1 from public.crm_appointments a where a.id<>v_row.id
    and a.dealership_id=p_dealership_id and a.vehicle_registration_number=v_reg
    and a.status='confirmed' and a.appointment_at>=now()-interval '12 hours'
    and not v_row.separate_service_authorized) then
    raise exception 'VEHICLE_ACTIVE_BOOKING_EXISTS'; end if;
 end if;
 if v_row.appointment_at=p_slot_at
  and v_row.pickup_address is not distinct from p_pickup_address
  and v_row.drop_address is not distinct from p_drop_address then
  return query select v_row.id,v_row.booking_reference,v_row.status,true;
  return;
 end if;
 update public.crm_appointments a set appointment_at=p_slot_at,
  pickup_address=p_pickup_address,drop_address=p_drop_address,
  notes=coalesce(p_notes,''),vehicle_registration_number=v_reg,
  booking_request_key=p_request_key
 where a.id=v_row.id and a.dealership_id=p_dealership_id;
 if v_row.pickup_address is not null then
  update public.crm_pickup_drop pd
   set requested_at=p_slot_at,pickup_address=p_pickup_address,
       drop_address=p_drop_address,updated_at=now()
   where pd.dealership_id=p_dealership_id and pd.mobile=p_mobile
    and pd.notes like 'Appointment '||p_booking_reference||':%';
 end if;
 insert into public.crm_appointment_changes(
  dealership_id,appointment_id,booking_reference,changed_by,action,
  old_appointment_at,new_appointment_at,notes)
 values(p_dealership_id,v_row.id,v_row.booking_reference,p_created_by,
  'rescheduled',v_row.appointment_at,p_slot_at,left(coalesce(p_notes,''),900));
 return query select v_row.id,v_row.booking_reference,'confirmed'::text,false;
end $$;

revoke all on function public.frontvox_reserve_vehicle_appointment(
 uuid,uuid,text,text,timestamptz,text,text,text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.frontvox_reserve_vehicle_appointment(
 uuid,uuid,text,text,timestamptz,text,text,text,text,text,text,boolean) to service_role;
revoke all on function public.frontvox_reschedule_vehicle_appointment(
 uuid,uuid,text,text,text,timestamptz,text,text,text,text) from public,anon,authenticated;
grant execute on function public.frontvox_reschedule_vehicle_appointment(
 uuid,uuid,text,text,text,timestamptz,text,text,text,text) to service_role;
