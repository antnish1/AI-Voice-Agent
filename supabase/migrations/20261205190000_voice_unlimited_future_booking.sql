-- Applied to Frontier AI Voice CRM Supabase on 2026-12-05.
-- Flexible future appointments: no finite time-slot capacity or blackout enforcement.
-- Keep explicit booking consent in the authenticated HTTPS API, idempotent request keys and pickup address validation.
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
  AND m.role IN ('super_admin','dealership_manager')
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

