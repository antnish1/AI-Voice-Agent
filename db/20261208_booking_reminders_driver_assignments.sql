-- Automated booking reminder queue and dispatch coordination.
-- Reminder calls are scheduled on booking confirmation; an external authorized caller must complete the actual dial.
create table if not exists public.crm_booking_reminders (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id),
  appointment_id uuid not null references public.crm_appointments(id) on delete cascade,
  due_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled','due','completed','missed','cancelled')),
  delivery_mode text not null default 'staff_call' check (delivery_mode in ('staff_call','ai_call')),
  actual_contact_at timestamptz,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (appointment_id)
);
create index if not exists crm_booking_reminders_due_idx on public.crm_booking_reminders(status,due_at);
create index if not exists crm_booking_reminders_dealer_idx on public.crm_booking_reminders(dealership_id,due_at);

create table if not exists public.crm_driver_assignments (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id),
  appointment_id uuid not null references public.crm_appointments(id) on delete cascade,
  driver_name text not null,
  driver_mobile text not null,
  departure_at timestamptz not null,
  notice_due_at timestamptz generated always as (departure_at - interval '1 hour') stored,
  notice_status text not null default 'pending' check (notice_status in ('pending','due','called','missed','cancelled')),
  notice_called_at timestamptz,
  assignment_status text not null default 'assigned' check (assignment_status in ('assigned','en_route','completed','cancelled')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (appointment_id),
  constraint driver_contact_format check (driver_mobile ~ '^[+]?[0-9]{10,15}$'),
  constraint driver_name_not_empty check (length(trim(driver_name)) between 2 and 150)
);
create index if not exists crm_driver_assignments_due_idx on public.crm_driver_assignments(notice_status,departure_at);
create index if not exists crm_driver_assignments_dealer_idx on public.crm_driver_assignments(dealership_id,departure_at);

create or replace function public.frontvox_booking_reminder_at(p_appointment timestamptz)
returns timestamptz language sql stable as $frontvox_fn$
  select timezone('Asia/Kolkata', date_trunc('day',timezone('Asia/Kolkata',p_appointment)) - interval '1 day' + interval '10 hours');
$frontvox_fn$;
create or replace function public.frontvox_sync_booking_reminder() returns trigger
language plpgsql security definer set search_path=public as $frontvox_fn$
declare v_due timestamptz;
begin
  if tg_op='DELETE' then return old; end if;
  if new.status <> 'confirmed' or new.appointment_at <= now() then
    update public.crm_booking_reminders set status='cancelled',updated_at=now()
      where appointment_id=new.id and status in ('scheduled','due');
    update public.crm_driver_assignments set notice_status='cancelled',assignment_status='cancelled',updated_at=now()
      where appointment_id=new.id and assignment_status not in ('cancelled','completed');
    return new;
  end if;
  v_due:=public.frontvox_booking_reminder_at(new.appointment_at);
  if v_due < now() then v_due:=least(now(), new.appointment_at - interval '10 minutes'); end if;
  insert into public.crm_booking_reminders(dealership_id,appointment_id,due_at,status)
  values(new.dealership_id,new.id,v_due,'scheduled')
  on conflict(appointment_id) do update
    set due_at=excluded.due_at,dealership_id=excluded.dealership_id,
        status=case when public.crm_booking_reminders.status='completed' and
            public.crm_booking_reminders.due_at=excluded.due_at then 'completed'
            else 'scheduled' end,updated_at=now();
  return new;
end $frontvox_fn$;
drop trigger if exists frontvox_booking_reminders_on_appointment on public.crm_appointments;
create trigger frontvox_booking_reminders_on_appointment
after insert or update of appointment_at,status on public.crm_appointments
for each row execute function public.frontvox_sync_booking_reminder();

insert into public.crm_booking_reminders(dealership_id,appointment_id,due_at,status)
select a.dealership_id,a.id,
 greatest(now(),public.frontvox_booking_reminder_at(a.appointment_at)),
 'scheduled'
from public.crm_appointments a
where a.status='confirmed' and a.appointment_at>now()
on conflict(appointment_id) do nothing;

alter table public.crm_booking_reminders enable row level security;
alter table public.crm_driver_assignments enable row level security;
drop policy if exists booking_reminders_read on public.crm_booking_reminders;
create policy booking_reminders_read on public.crm_booking_reminders for select to authenticated
using (frontier_password_setup_complete() and (auth.uid()='5bd78ada-44f5-4045-a9fb-75c9dad69893'::uuid or exists(select 1 from public.memberships m where m.user_id=auth.uid() and m.dealership_id=crm_booking_reminders.dealership_id)));
drop policy if exists driver_assignments_read on public.crm_driver_assignments;
create policy driver_assignments_read on public.crm_driver_assignments for select to authenticated
using (frontier_password_setup_complete() and (auth.uid()='5bd78ada-44f5-4045-a9fb-75c9dad69893'::uuid or exists(select 1 from public.memberships m where m.user_id=auth.uid() and m.dealership_id=crm_driver_assignments.dealership_id)));
drop policy if exists booking_reminders_write on public.crm_booking_reminders;
create policy booking_reminders_write on public.crm_booking_reminders for all to authenticated
using (frontier_it_can_write(dealership_id)) with check (frontier_it_can_write(dealership_id));
drop policy if exists driver_assignments_write on public.crm_driver_assignments;
create policy driver_assignments_write on public.crm_driver_assignments for all to authenticated
using (frontier_it_can_write(dealership_id)) with check (frontier_it_can_write(dealership_id));
revoke all on public.crm_booking_reminders,public.crm_driver_assignments from anon;
grant select,insert,update on public.crm_booking_reminders,public.crm_driver_assignments to authenticated;
grant all on public.crm_booking_reminders,public.crm_driver_assignments to service_role;
),
  constraint driver_name_not_empty check (length(trim(driver_name)) between 2 and 150)
);
create index if not exists crm_driver_assignments_due_idx on public.crm_driver_assignments(notice_status,departure_at);
create index if not exists crm_driver_assignments_dealer_idx on public.crm_driver_assignments(dealership_id,departure_at);

create or replace function public.frontvox_booking_reminder_at(p_appointment timestamptz)
returns timestamptz language sql immutable as $frontvox_fn$
  select (((p_appointment at time zone 'Asia/Kolkata')::date - interval '1 day') + interval '10 hours') at time zone 'Asia/Kolkata';
$frontvox_fn$;
create or replace function public.frontvox_sync_booking_reminder() returns trigger
language plpgsql security definer set search_path=public as $frontvox_fn$
declare v_due timestamptz;
begin
  if tg_op='DELETE' then return old; end if;
  if new.status <> 'confirmed' or new.appointment_at <= now() then
    update public.crm_booking_reminders set status='cancelled',updated_at=now()
      where appointment_id=new.id and status in ('scheduled','due');
    update public.crm_driver_assignments set notice_status='cancelled',assignment_status='cancelled',updated_at=now()
      where appointment_id=new.id and assignment_status not in ('cancelled','completed');
    return new;
  end if;
  v_due:=public.frontvox_booking_reminder_at(new.appointment_at);
  if v_due < now() then v_due:=least(now(), new.appointment_at - interval '10 minutes'); end if;
  insert into public.crm_booking_reminders(dealership_id,appointment_id,due_at,status)
  values(new.dealership_id,new.id,v_due,'scheduled')
  on conflict(appointment_id) do update
    set due_at=excluded.due_at,dealership_id=excluded.dealership_id,
        status=case when public.crm_booking_reminders.status='completed' and
            public.crm_booking_reminders.due_at=excluded.due_at then 'completed'
            else 'scheduled' end,updated_at=now();
  return new;
end $frontvox_fn$;
drop trigger if exists frontvox_booking_reminders_on_appointment on public.crm_appointments;
create trigger frontvox_booking_reminders_on_appointment
after insert or update of appointment_at,status on public.crm_appointments
for each row execute function public.frontvox_sync_booking_reminder();

insert into public.crm_booking_reminders(dealership_id,appointment_id,due_at,status)
select a.dealership_id,a.id,
 greatest(now(),public.frontvox_booking_reminder_at(a.appointment_at)),
 'scheduled'
from public.crm_appointments a
where a.status='confirmed' and a.appointment_at>now()
on conflict(appointment_id) do nothing;

alter table public.crm_booking_reminders enable row level security;
alter table public.crm_driver_assignments enable row level security;
drop policy if exists booking_reminders_read on public.crm_booking_reminders;
create policy booking_reminders_read on public.crm_booking_reminders for select to authenticated
using (frontier_password_setup_complete() and (auth.uid()='5bd78ada-44f5-4045-a9fb-75c9dad69893'::uuid or exists(select 1 from public.memberships m where m.user_id=auth.uid() and m.dealership_id=crm_booking_reminders.dealership_id)));
drop policy if exists driver_assignments_read on public.crm_driver_assignments;
create policy driver_assignments_read on public.crm_driver_assignments for select to authenticated
using (frontier_password_setup_complete() and (auth.uid()='5bd78ada-44f5-4045-a9fb-75c9dad69893'::uuid or exists(select 1 from public.memberships m where m.user_id=auth.uid() and m.dealership_id=crm_driver_assignments.dealership_id)));
drop policy if exists booking_reminders_write on public.crm_booking_reminders;
create policy booking_reminders_write on public.crm_booking_reminders for all to authenticated
using (frontier_it_can_write(dealership_id)) with check (frontier_it_can_write(dealership_id));
drop policy if exists driver_assignments_write on public.crm_driver_assignments;
create policy driver_assignments_write on public.crm_driver_assignments for all to authenticated
using (frontier_it_can_write(dealership_id)) with check (frontier_it_can_write(dealership_id));
revoke all on public.crm_booking_reminders,public.crm_driver_assignments from anon;
grant select,insert,update on public.crm_booking_reminders,public.crm_driver_assignments to authenticated;
grant all on public.crm_booking_reminders,public.crm_driver_assignments to service_role;
