-- Future booking references are unique FIVE-DIGIT numeric strings, 10000–99999.
-- Existing references are preserved for historical bookings.
-- This sequence is deliberately NO CYCLE: exhaustion errors rather than recycling an ID.
create sequence if not exists public.crm_booking_reference_five_digit_seq
 as bigint increment by 1 minvalue 10000 maxvalue 99999 start with 10000 no cycle;
revoke all on sequence public.crm_booking_reference_five_digit_seq from PUBLIC,anon,authenticated;
grant usage,select on sequence public.crm_booking_reference_five_digit_seq to service_role;

create or replace function public.frontier_reserve_appointment(
 p_dealership_id uuid, p_created_by uuid, p_customer_name text,
 p_mobile text, p_slot_at timestamptz, p_kind text,
 p_pickup_address text, p_drop_address text, p_notes text,
 p_request_key text, p_source text default 'voice_agent'
) returns table (appointment_id uuid, booking_reference text, appointment_status text, duplicate_request boolean)
language plpgsql security definer set search_path = ''
as $$
declare v_slot public.crm_booking_slots%rowtype;
 v_row public.crm_appointments%rowtype; v_taken integer;
 v_reference text; v_purpose text;
begin
 if p_dealership_id is null or p_created_by is null or not exists (
  select 1 from public.memberships m where m.user_id=p_created_by and m.dealership_id=p_dealership_id
  and m.role in ('super_admin','dealership_manager')
 ) then raise exception 'UNAUTHORIZED_BOOKING_ACTOR'; end if;
 if p_kind not in ('service','pickup') or trim(coalesce(p_customer_name,''))='' or
  trim(coalesce(p_mobile,'')) !~ '^[+]?[1-9][0-9]{7,14}$' or
  length(coalesce(p_customer_name,''))>150 or length(coalesce(p_notes,''))>1800 or
  p_slot_at<=now() or p_slot_at>now()+interval '90 days' or
  p_request_key is null or length(p_request_key) not between 12 and 128 or
  p_source not in ('voice_agent','staff_console')
 then raise exception 'INVALID_BOOKING_INPUT'; end if;
 if p_kind='pickup' and (
  length(trim(coalesce(p_pickup_address,'')))<5 or length(trim(coalesce(p_drop_address,'')))<5
  or length(coalesce(p_pickup_address,''))>500 or length(coalesce(p_drop_address,''))>500
 ) then raise exception 'PICKUP_ADDRESS_REQUIRED'; end if;
 select * into v_row from public.crm_appointments
  where dealership_id=p_dealership_id and booking_request_key=p_request_key limit 1;
 if found then
  if v_row.mobile<>p_mobile or v_row.appointment_at<>p_slot_at or v_row.status<>'confirmed'
  then raise exception 'BOOKING_REQUEST_CONFLICT'; end if;
  return query select v_row.id,v_row.booking_reference,v_row.status,true; return;
 end if;
 if exists (
   select 1 from public.crm_booking_blackouts b
   where b.dealership_id=p_dealership_id
     and b.day=(p_slot_at at time zone 'Asia/Kolkata')::date
     and b.kind in ('all',p_kind)
 ) then raise exception 'DAY_CLOSED'; end if;
 select * into v_slot from public.crm_booking_slots
  where dealership_id=p_dealership_id and slot_at=p_slot_at and kind=p_kind
  and enabled=true for update;
 if not found then raise exception 'SLOT_UNAVAILABLE'; end if;
 select count(*) into v_taken from public.crm_appointments
  where booking_slot_id=v_slot.id and status='confirmed';
 if v_taken>=v_slot.capacity then raise exception 'SLOT_FULL'; end if;
 if exists(select 1 from public.crm_appointments
  where dealership_id=p_dealership_id and mobile=p_mobile and appointment_at=p_slot_at and status='confirmed')
 then raise exception 'CUSTOMER_ALREADY_BOOKED'; end if;
 v_reference:=nextval('public.crm_booking_reference_five_digit_seq'::regclass)::text;
 v_purpose:=case when p_kind='pickup' then 'Service with pickup and drop' else 'Service visit' end;
 insert into public.crm_appointments(
 dealership_id,customer_name,mobile,appointment_at,purpose,status,
 workshop_confirmed,notes,created_by,booking_slot_id,booking_reference,
 booking_request_key,booking_source,pickup_address,drop_address)
 values(p_dealership_id,trim(p_customer_name),trim(p_mobile),p_slot_at,v_purpose,'confirmed',
 true,coalesce(p_notes,''),p_created_by,v_slot.id,v_reference,p_request_key,p_source,
 nullif(trim(coalesce(p_pickup_address,'')),''),nullif(trim(coalesce(p_drop_address,'')),''))
 returning * into v_row;
 if p_kind='pickup' then
 insert into public.crm_pickup_drop(
 dealership_id,customer_name,mobile,pickup_address,drop_address,requested_at,
 status,workshop_confirmed,notes,created_by)
 values(p_dealership_id,trim(p_customer_name),trim(p_mobile),trim(p_pickup_address),
 trim(p_drop_address),p_slot_at,'confirmed',true,
 'Appointment '||v_reference||': '||left(coalesce(p_notes,''),1900),p_created_by);
 end if;
 return query select v_row.id,v_row.booking_reference,v_row.status,false;
end $$;
revoke all on function public.frontier_reserve_appointment(uuid,uuid,text,text,timestamptz,text,text,text,text,text,text) from PUBLIC,anon,authenticated;
grant execute on function public.frontier_reserve_appointment(uuid,uuid,text,text,timestamptz,text,text,text,text,text,text) to service_role;
