-- Correct inherited phone validation: use [+]? instead of an inconsistently
-- escaped backslash-plus regexp. Phone remains restricted to international digits.
alter table public.crm_callbacks drop constraint if exists crm_callbacks_mobile_check;
alter table public.crm_callbacks add constraint crm_callbacks_mobile_check
 check(mobile ~ '^[+]?[1-9][0-9]{7,14}$');
alter table public.crm_voice_actions drop constraint if exists crm_voice_actions_mobile_check;
alter table public.crm_voice_actions add constraint crm_voice_actions_mobile_check
 check(mobile ~ '^[+]?[1-9][0-9]{7,14}$');
alter table public.crm_vehicle_outreach_suppressions drop constraint if exists crm_vehicle_outreach_suppressions_mobile_check;
alter table public.crm_vehicle_outreach_suppressions add constraint crm_vehicle_outreach_suppressions_mobile_check
 check(mobile ~ '^[+]?[1-9][0-9]{7,14}$');
alter table public.crm_contact_suppressions drop constraint if exists crm_contact_suppressions_mobile_check;
alter table public.crm_contact_suppressions add constraint crm_contact_suppressions_mobile_check
 check(mobile ~ '^[+]?[1-9][0-9]{7,14}$');
