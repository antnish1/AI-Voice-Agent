-- Stage 1: vehicle-aware voice bookings. Do not infer vehicle identity from shared QA phone numbers.
alter table public.crm_appointments
  add column if not exists vehicle_registration_number text,
  add column if not exists separate_service_authorized boolean not null default false;
alter table public.crm_appointments
  add constraint crm_appointment_vehicle_registration_format
  check (vehicle_registration_number is null or vehicle_registration_number ~ '^[A-Z0-9]{5,20}$');
create index if not exists crm_appointment_vehicle_history_idx
  on public.crm_appointments(dealership_id,vehicle_registration_number,appointment_at desc)
  where vehicle_registration_number is not null;

create table if not exists public.crm_appointment_changes (
 id uuid primary key default gen_random_uuid(),
 dealership_id uuid not null references public.dealerships(id),
 appointment_id uuid not null references public.crm_appointments(id) on delete cascade,
 booking_reference text not null,
 changed_by uuid not null,
 action text not null check (action in ('rescheduled')),
 old_appointment_at timestamptz not null,
 new_appointment_at timestamptz not null,
 notes text not null default '',
 created_at timestamptz not null default now()
);
create index if not exists crm_appointment_changes_dealer_idx
 on public.crm_appointment_changes(dealership_id,appointment_id,created_at desc);
alter table public.crm_appointment_changes enable row level security;
drop policy if exists crm_appointment_changes_read on public.crm_appointment_changes;
create policy crm_appointment_changes_read on public.crm_appointment_changes for select to authenticated
using (exists(select 1 from public.memberships m where m.user_id=auth.uid()
 and m.dealership_id=crm_appointment_changes.dealership_id));
revoke all on public.crm_appointment_changes from anon,authenticated;
grant select on public.crm_appointment_changes to authenticated;
grant all on public.crm_appointment_changes to service_role;

-- All writes carrying a verified vehicle identifier must satisfy the same
-- invariant, including manual CRM writes. An advisory lock closes the
-- two-simultaneous-requests race. A distinct explicitly approved service
-- is allowed only through the dedicated voice workflow flag.
create or replace function public.frontvox_guard_vehicle_duplicate()
returns trigger language plpgsql security invoker set search_path=public as $$
declare v_existing uuid;
begin
 if new.vehicle_registration_number is not null then
   new.vehicle_registration_number :=
    upper(regexp_replace(new.vehicle_registration_number,'[^A-Za-z0-9]','','g'));
   if new.vehicle_registration_number !~ '^[A-Z0-9]{5,20}$' then
     raise exception 'INVALID_VEHICLE_REGISTRATION';
   end if;
 end if;
 if new.status='confirmed' and new.vehicle_registration_number is not null then
  perform pg_advisory_xact_lock(hashtextextended(
    new.dealership_id::text||':'||new.vehicle_registration_number,0));
  if not new.separate_service_authorized then
   select a.id into v_existing from public.crm_appointments a
   where a.dealership_id=new.dealership_id
     and a.vehicle_registration_number=new.vehicle_registration_number
     and a.status='confirmed' and a.appointment_at>=now()-interval '12 hours'
     and a.id is distinct from new.id
   order by a.appointment_at limit 1;
   if v_existing is not null then
    raise exception 'VEHICLE_ACTIVE_BOOKING_EXISTS' using errcode='23505';
   end if;
  end if;
 end if;
 return new;
end $$;
drop trigger if exists frontvox_vehicle_duplicate_guard on public.crm_appointments;
create trigger frontvox_vehicle_duplicate_guard
before insert or update of dealership_id,vehicle_registration_number,status,appointment_at,separate_service_authorized
on public.crm_appointments for each row
execute function public.frontvox_guard_vehicle_duplicate();

-- Atomic wrapper retains the existing validated flexible-slot booking logic
-- and its existing pickup/reminder triggers. Existing API callers remain
-- compatible; only new vehicle-aware calls use this wrapper.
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
