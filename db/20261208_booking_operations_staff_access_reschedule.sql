-- Expand operational access to staff who carry out reminder and dispatch calls.
drop policy if exists booking_reminders_write on public.crm_booking_reminders;
create policy booking_reminders_write on public.crm_booking_reminders for all to authenticated
using (frontier_it_can_write(dealership_id) or exists(
 select 1 from public.memberships m where m.user_id=(select auth.uid()) and
 m.dealership_id=crm_booking_reminders.dealership_id and m.role in ('dealership_manager','crm_executive','service_team')))
with check (frontier_it_can_write(dealership_id) or exists(
 select 1 from public.memberships m where m.user_id=(select auth.uid()) and
 m.dealership_id=crm_booking_reminders.dealership_id and m.role in ('dealership_manager','crm_executive','service_team')));
drop policy if exists driver_assignments_write on public.crm_driver_assignments;
create policy driver_assignments_write on public.crm_driver_assignments for all to authenticated
using (frontier_it_can_write(dealership_id) or exists(
 select 1 from public.memberships m where m.user_id=(select auth.uid()) and
 m.dealership_id=crm_driver_assignments.dealership_id and m.role in ('dealership_manager','service_team')))
with check (frontier_it_can_write(dealership_id) or exists(
 select 1 from public.memberships m where m.user_id=(select auth.uid()) and
 m.dealership_id=crm_driver_assignments.dealership_id and m.role in ('dealership_manager','service_team')));

-- Existing assignments must be reconfirmed when the appointment moves.
create or replace function public.frontvox_invalidate_rescheduled_driver() returns trigger
language plpgsql security definer set search_path=public as $driver_reschedule$
begin
 if new.appointment_at is distinct from old.appointment_at then
  update public.crm_driver_assignments
    set notice_status='cancelled',assignment_status='cancelled',updated_at=now()
    where appointment_id=new.id and assignment_status not in ('completed','cancelled');
 end if;
 return new;
end $driver_reschedule$;
drop trigger if exists frontvox_invalidate_driver_when_booking_moves on public.crm_appointments;
create trigger frontvox_invalidate_driver_when_booking_moves
after update of appointment_at on public.crm_appointments
for each row execute function public.frontvox_invalidate_rescheduled_driver();
