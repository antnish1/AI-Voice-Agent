-- Store durable provider identities and single-attempt dispatch state.
alter table public.crm_booking_reminders
 add column if not exists dispatch_status text not null default 'not_requested'
 check (dispatch_status in ('not_requested','claimed','campaign_created','submitted','answered','unreachable','unknown','failed')),
 add column if not exists dispatch_claimed_at timestamptz,
 add column if not exists dispatched_at timestamptz,
 add column if not exists sarvam_campaign_id text,
 add column if not exists sarvam_cohort_id text,
 add column if not exists sarvam_interaction_id text,
 add column if not exists provider_outcome text,
 add column if not exists dispatch_error text;
create unique index if not exists crm_booking_reminders_provider_campaign_unique
 on public.crm_booking_reminders(sarvam_campaign_id) where sarvam_campaign_id is not null;
create index if not exists crm_booking_reminders_dispatch_idx
 on public.crm_booking_reminders(status,dispatch_status,due_at);
