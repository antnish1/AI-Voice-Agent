-- Rolling 30-day appointment availability for the Voice CRM.
-- Rules are intentionally inactive until the dealership manager confirms hours and capacity.
create table if not exists public.crm_booking_schedule_rules (
 dealership_id uuid not null references public.dealerships(id) on delete cascade,
 kind text not null check (kind in ('service','pickup')),
 weekdays smallint[] not null default array[1,2,3,4,5,6]::smallint[],
 start_time time without time zone not null default '09:00',
 end_time time without time zone not null default '18:00',
 slot_minutes integer not null default 60 check (slot_minutes in (15,30,45,60,90,120)),
 capacity integer not null default 1 check (capacity between 1 and 20),
 enabled boolean not null default false,
 updated_at timestamptz not null default now(),
 primary key (dealership_id,kind),
 constraint booking_rules_days_valid check (
  cardinality(weekdays) between 1 and 7
  and weekdays <@ array[0,1,2,3,4,5,6]::smallint[]
 ),
 constraint booking_rules_hours_valid check (
  end_time > start_time
  and end_time - start_time >= make_interval(mins => slot_minutes)
 )
);
create table if not exists public.crm_booking_blackouts (
 id uuid primary key default gen_random_uuid(),
 dealership_id uuid not null references public.dealerships(id) on delete cascade,
 day date not null,
 kind text not null check (kind in ('all','service','pickup')),
 reason text not null default '',
 created_at timestamptz not null default now(),
 unique(dealership_id,day,kind)
);
create index if not exists crm_booking_blackout_dealer_day on public.crm_booking_blackouts(dealership_id,day);
create table if not exists public.crm_booking_generation_state (
 dealership_id uuid primary key references public.dealerships(id) on delete cascade,
 generated_on date,
 generated_at timestamptz
);
alter table public.crm_booking_slots
 add column if not exists slot_source text not null default 'manual'
 check (slot_source in ('manual','auto'));

alter table public.crm_booking_schedule_rules enable row level security;
alter table public.crm_booking_blackouts enable row level security;
alter table public.crm_booking_generation_state enable row level security;

revoke all on public.crm_booking_schedule_rules from anon,authenticated;
revoke all on public.crm_booking_blackouts from anon,authenticated;
revoke all on public.crm_booking_generation_state from anon,authenticated;
grant select,insert,update on public.crm_booking_schedule_rules to authenticated;
grant select,insert,delete on public.crm_booking_blackouts to authenticated;

create policy booking_rules_read on public.crm_booking_schedule_rules for select to authenticated
 using (exists(select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.dealership_id=crm_booking_schedule_rules.dealership_id));
create policy booking_rules_add on public.crm_booking_schedule_rules for insert to authenticated
 with check (exists(select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.dealership_id=crm_booking_schedule_rules.dealership_id and m.role in ('super_admin','dealership_manager')));
create policy booking_rules_edit on public.crm_booking_schedule_rules for update to authenticated
 using (exists(select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.dealership_id=crm_booking_schedule_rules.dealership_id and m.role in ('super_admin','dealership_manager')))
 with check (exists(select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.dealership_id=crm_booking_schedule_rules.dealership_id and m.role in ('super_admin','dealership_manager')));

create policy booking_blackouts_read on public.crm_booking_blackouts for select to authenticated
 using (exists(select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.dealership_id=crm_booking_blackouts.dealership_id));
create policy booking_blackouts_add on public.crm_booking_blackouts for insert to authenticated
 with check (exists(select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.dealership_id=crm_booking_blackouts.dealership_id and m.role in ('super_admin','dealership_manager')));
create policy booking_blackouts_remove on public.crm_booking_blackouts for delete to authenticated
 using (exists(select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.dealership_id=crm_booking_blackouts.dealership_id and m.role in ('super_admin','dealership_manager')));

-- Service-role-only generator. Runs at most once per IST day unless explicitly forced
-- after a manager changes working hours, capacities, or a closed date.
-- Auto-managed slots are reconciled; manual slots and all confirmed appointments are retained.
create or replace function public.frontier_generate_booking_slots(
 p_dealership_id uuid, p_force boolean default false
) returns integer
language plpgsql security definer set search_path = ''
as $$
declare v_day date := (now() at time zone 'Asia/Kolkata')::date;
 v_begin timestamptz := v_day::timestamp at time zone 'Asia/Kolkata';
 v_end timestamptz := (v_day+30)::timestamp at time zone 'Asia/Kolkata';
 v_count integer := 0;
begin
 if not exists(select 1 from public.dealerships where id=p_dealership_id) then
  raise exception 'INVALID_DEALERSHIP';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_dealership_id::text),20261204);
 if not p_force and exists(select 1 from public.crm_booking_generation_state
  where dealership_id=p_dealership_id and generated_on=v_day) then return 0; end if;

 update public.crm_booking_slots set enabled=false
 where dealership_id=p_dealership_id and slot_source='auto'
   and slot_at>=v_begin and slot_at<v_end and enabled=true;

 insert into public.crm_booking_slots(dealership_id,slot_at,kind,capacity,enabled,slot_source)
 select rule.dealership_id,
  ((v_day + daynum.i)::timestamp + rule.start_time +
   make_interval(mins => block.i*rule.slot_minutes)) at time zone 'Asia/Kolkata',
  rule.kind,rule.capacity,true,'auto'
 from public.crm_booking_schedule_rules rule
 cross join lateral pg_catalog.generate_series(0,29) as daynum(i)
 cross join lateral pg_catalog.generate_series(
  0,(floor(extract(epoch from (rule.end_time-rule.start_time))/60.0/rule.slot_minutes)::integer-1)
 ) as block(i)
 where rule.dealership_id=p_dealership_id and rule.enabled=true
   and extract(dow from (v_day+daynum.i))::smallint=any(rule.weekdays)
   and not exists (
    select 1 from public.crm_booking_blackouts closed
    where closed.dealership_id=p_dealership_id and closed.day=v_day+daynum.i
     and closed.kind in ('all',rule.kind)
   )
   and (((v_day+daynum.i)::timestamp + rule.start_time +
         make_interval(mins => block.i*rule.slot_minutes))
         at time zone 'Asia/Kolkata') > now()+interval '2 minutes'
 on conflict(dealership_id,slot_at,kind) do update set
  enabled=true,
  capacity=greatest(excluded.capacity,
   (select count(*)::integer from public.crm_appointments a
     where a.booking_slot_id=crm_booking_slots.id and a.status='confirmed'))
 where crm_booking_slots.slot_source='auto';

 get diagnostics v_count=row_count;
 insert into public.crm_booking_generation_state(dealership_id,generated_on,generated_at)
 values (p_dealership_id,v_day,now())
 on conflict(dealership_id) do update set generated_on=excluded.generated_on,generated_at=excluded.generated_at;
 return v_count;
end $$;
revoke all on function public.frontier_generate_booking_slots(uuid,boolean) from public,anon,authenticated;
grant execute on function public.frontier_generate_booking_slots(uuid,boolean) to service_role;

-- Blocked dates are enforced at the database booking boundary, even for manual slots.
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
