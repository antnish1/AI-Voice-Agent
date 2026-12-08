-- Allow managers to record operational reminder/driver actions only within their dealership.
-- Keep the IT super user cross-dealership access from frontier_it_can_write.
drop policy if exists booking_reminders_write on public.crm_booking_reminders;
create policy booking_reminders_write on public.crm_booking_reminders for all to authenticated
using (frontier_it_can_write(dealership_id) or exists(
 select 1 from public.memberships m where m.user_id=(select auth.uid())
 and m.dealership_id=crm_booking_reminders.dealership_id and m.role='dealership_manager'))
with check (frontier_it_can_write(dealership_id) or exists(
 select 1 from public.memberships m where m.user_id=(select auth.uid())
 and m.dealership_id=crm_booking_reminders.dealership_id and m.role='dealership_manager'));
drop policy if exists driver_assignments_write on public.crm_driver_assignments;
create policy driver_assignments_write on public.crm_driver_assignments for all to authenticated
using (frontier_it_can_write(dealership_id) or exists(
 select 1 from public.memberships m where m.user_id=(select auth.uid())
 and m.dealership_id=crm_driver_assignments.dealership_id and m.role='dealership_manager'))
with check (frontier_it_can_write(dealership_id) or exists(
 select 1 from public.memberships m where m.user_id=(select auth.uid())
 and m.dealership_id=crm_driver_assignments.dealership_id and m.role='dealership_manager'));
