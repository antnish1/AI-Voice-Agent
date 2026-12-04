-- Voice CRM booking slots and atomic appointment reservation.
-- Apply to the dedicated AI VOICE AGENT Supabase project, never InsureIT.
create table if not exists public.crm_booking_slots (
 id uuid primary key default gen_random_uuid(),
 dealership_id uuid not null references public.dealerships(id) on delete cascade,
 slot_at timestamptz not null,
 kind text not null check (kind in ('service','pickup')),
 capacity integer not null default 1 check (capacity between 1 and 20),
 enabled boolean not null default true,
 created_at timestamptz not null default now(),
 unique (dealership_id, slot_at, kind)
);
create index if not exists crm_booking_slots_dealer_time on public.crm_booking_slots(dealership_id,slot_at);
alter table public.crm_booking_slots enable row level security;
revoke all on public.crm_booking_slots from anon,authenticated;
grant select,insert,update on public.crm_booking_slots to authenticated;
create policy crm_booking_slots_read on public.crm_booking_slots for select to authenticated
 using (exists(select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.dealership_id=crm_booking_slots.dealership_id));
create policy crm_booking_slots_write on public.crm_booking_slots for insert to authenticated
 with check (exists(select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.dealership_id=crm_booking_slots.dealership_id and m.role in ('super_admin','dealership_manager')));
create policy crm_booking_slots_edit on public.crm_booking_slots for update to authenticated
 using (exists(select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.dealership_id=crm_booking_slots.dealership_id and m.role in ('super_admin','dealership_manager')))
 with check (exists(select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.dealership_id=crm_booking_slots.dealership_id and m.role in ('super_admin','dealership_manager')));

alter table public.crm_appointments
 add column if not exists booking_slot_id uuid references public.crm_booking_slots(id),
 add column if not exists booking_reference text,
 add column if not exists booking_request_key text,
 add column if not exists booking_source text not null default 'manual',
 add column if not exists pickup_address text,
 add column if not exists drop_address text;
create unique index if not exists crm_appointments_booking_reference_uq on public.crm_appointments(booking_reference) where booking_reference is not null;
create unique index if not exists crm_appointments_booking_request_uq on public.crm_appointments(dealership_id,booking_request_key) where booking_request_key is not null;
create index if not exists crm_appointments_slot_status_idx on public.crm_appointments(booking_slot_id,status);
alter table public.crm_appointments add constraint crm_appointments_booking_source_check check(booking_source in ('manual','voice_agent','staff_console'));
-- Update existing UI-created requests: they retain booking_slot_id NULL and status=requested.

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
  trim(coalesce(p_mobile,'')) !~ '^[+]?[1-9][0-9]{7,14} or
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
 v_reference:='MG-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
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
revoke all on function public.frontier_reserve_appointment(uuid,uuid,text,text,timestamptz,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.frontier_reserve_appointment(uuid,uuid,text,text,timestamptz,text,text,text,text,text,text) to service_role;
 or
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
 v_reference:='MG-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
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
revoke all on function public.frontier_reserve_appointment(uuid,uuid,text,text,timestamptz,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.frontier_reserve_appointment(uuid,uuid,text,text,timestamptz,text,text,text,text,text,text) to service_role;
