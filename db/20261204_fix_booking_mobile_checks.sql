-- Existing CRM phone checks use an escaped + that incorrectly rejects E.164 numbers.
-- Preserve the original numeric length rules while accepting optional leading +.
alter table public.crm_appointments drop constraint if exists crm_appointments_mobile_check;
alter table public.crm_appointments add constraint crm_appointments_mobile_check
 check(mobile ~ '^[+]?[1-9][0-9]{7,14}$');
alter table public.crm_pickup_drop drop constraint if exists crm_pickup_drop_mobile_check;
alter table public.crm_pickup_drop add constraint crm_pickup_drop_mobile_check
 check(mobile ~ '^[+]?[1-9][0-9]{7,14}$');
