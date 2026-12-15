-- Frontier KIA v110 service appointment integration. Scoped actor permission ONLY.
-- Existing MG permissions, duplicate prevention, time and vehicle guards are preserved.
-- KIA's dedicated CRM service account has 'management', not 'dealership_manager'.
-- Additional eligibility is restricted to the exact KIA dealership, exact KIA
-- staff account, and service-role backend JWT; it does NOT grant broader UI rights.
-- Two existing SECURITY DEFINER functions retained verbatim apart from the guard.
CREATE OR REPLACE FUNCTION public.frontier_reserve_appointment(p_dealership_id uuid, p_created_by uuid, p_customer_name text, p_mobile text, p_slot_at timestamp with time zone, p_kind text, p_pickup_address text, p_drop_address text, p_notes text, p_request_key text, p_source text DEFAULT 'voice_agent'::text)
 RETURNS TABLE(appointment_id uuid, booking_reference text, appointment_status text, duplicate_request boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_row public.crm_appointments%rowtype;
 v_reference text;
 v_purpose text;
BEGIN
 IF p_dealership_id IS NULL OR p_created_by IS NULL OR NOT EXISTS (
  SELECT 1 FROM public.memberships m
  WHERE m.user_id=p_created_by AND m.dealership_id=p_dealership_id
  AND (m.role IN ('super_admin','dealership_manager') OR (p_dealership_id='a5e3b4ad-896f-4651-b81b-5e8daa299a4f'::uuid and p_created_by='cc0ea652-aa6d-4f3f-abcd-d6402f56b8f3'::uuid and m.role='management' and current_setting('request.jwt.claim.role',true)='service_role'))
 ) THEN RAISE EXCEPTION 'UNAUTHORIZED_BOOKING_ACTOR'; END IF;
 IF p_kind NOT IN ('service','pickup') OR trim(coalesce(p_customer_name,''))=''
  OR trim(coalesce(p_mobile,'')) !~ '^[+]?[1-9][0-9]{7,14}$'
  OR length(coalesce(p_customer_name,''))>150 OR length(coalesce(p_notes,''))>1800
  OR p_slot_at IS NULL OR p_slot_at <= now()
  OR p_request_key IS NULL OR length(p_request_key) NOT BETWEEN 12 AND 128
  OR p_source NOT IN ('voice_agent','staff_console')
 THEN RAISE EXCEPTION 'INVALID_BOOKING_INPUT'; END IF;
 IF p_kind='pickup' AND (
  length(trim(coalesce(p_pickup_address,'')))<5 OR length(trim(coalesce(p_drop_address,'')))<5
  OR length(coalesce(p_pickup_address,''))>500 OR length(coalesce(p_drop_address,''))>500
 ) THEN RAISE EXCEPTION 'PICKUP_ADDRESS_REQUIRED'; END IF;
 -- Same request retries return the original confirmation, rather than creating duplicates.
 SELECT * INTO v_row FROM public.crm_appointments
 WHERE dealership_id=p_dealership_id AND booking_request_key=p_request_key LIMIT 1;
 IF FOUND THEN
  IF v_row.mobile<>p_mobile OR v_row.appointment_at<>p_slot_at OR v_row.status<>'confirmed'
  THEN RAISE EXCEPTION 'BOOKING_REQUEST_CONFLICT'; END IF;
  RETURN QUERY SELECT v_row.id,v_row.booking_reference,v_row.status,true;
  RETURN;
 END IF;
 -- Capacity, schedule, blackout days, missing configured slot and slot limits
 -- are deliberately NOT booking constraints for customer-requested times.
 -- A null booking_slot_id denotes a flexible, non-capacity-limited reservation.
 v_reference:=nextval('public.crm_booking_reference_five_digit_seq'::regclass)::text;
 v_purpose:=CASE WHEN p_kind='pickup' THEN 'Service with pickup and drop' ELSE 'Service visit' END;
 INSERT INTO public.crm_appointments(
  dealership_id,customer_name,mobile,appointment_at,purpose,status,
  workshop_confirmed,notes,created_by,booking_slot_id,booking_reference,
  booking_request_key,booking_source,pickup_address,drop_address
 ) VALUES (
  p_dealership_id,trim(p_customer_name),trim(p_mobile),p_slot_at,v_purpose,'confirmed',
  true,coalesce(p_notes,''),p_created_by,NULL,v_reference,
  p_request_key,p_source,
  nullif(trim(coalesce(p_pickup_address,'')),''),
  nullif(trim(coalesce(p_drop_address,'')),'')
 ) RETURNING * INTO v_row;
 IF p_kind='pickup' THEN
  INSERT INTO public.crm_pickup_drop(
   dealership_id,customer_name,mobile,pickup_address,drop_address,requested_at,
   status,workshop_confirmed,notes,created_by
  ) VALUES (
   p_dealership_id,trim(p_customer_name),trim(p_mobile),trim(p_pickup_address),
   trim(p_drop_address),p_slot_at,'confirmed',true,
   'Appointment '||v_reference||': '||left(coalesce(p_notes,''),1900),p_created_by
  );
 END IF;
 RETURN QUERY SELECT v_row.id,v_row.booking_reference,v_row.status,false;
END $function$


CREATE OR REPLACE FUNCTION public.frontvox_reserve_vehicle_appointment(p_dealership_id uuid, p_created_by uuid, p_customer_name text, p_mobile text, p_slot_at timestamp with time zone, p_kind text, p_pickup_address text, p_drop_address text, p_notes text, p_request_key text, p_vehicle_registration text, p_allow_separate boolean DEFAULT false)
 RETURNS TABLE(appointment_id uuid, booking_reference text, appointment_status text, duplicate_request boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
   and m.dealership_id=p_dealership_id and (m.role in ('super_admin','dealership_manager') OR (p_dealership_id='a5e3b4ad-896f-4651-b81b-5e8daa299a4f'::uuid and p_created_by='cc0ea652-aa6d-4f3f-abcd-d6402f56b8f3'::uuid and m.role='management' and current_setting('request.jwt.claim.role',true)='service_role'))) then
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
end $function$

