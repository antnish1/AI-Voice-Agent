-- Verified Sarvam outcome -> actionable, idempotent private CRM work.
-- A sold vehicle suppresses only that mobile + registration; it is NOT a global DNC.
alter table public.crm_callbacks
 add column if not exists source_call_record_id uuid unique references public.voice_call_records(id) on delete set null;

alter table public.voice_call_records
 add column if not exists human_status text not null default 'unknown'
 check (human_status in ('unknown','human','voicemail'));

create table if not exists public.crm_voice_actions (
 id uuid primary key default gen_random_uuid(),
 dealership_id uuid not null references public.dealerships(id) on delete cascade,
 call_record_id uuid not null references public.voice_call_records(id) on delete cascade,
 customer_id uuid references public.customers(id) on delete set null,
 mobile text not null check(mobile ~ '^\\+?[1-9][0-9]{7,14}$'),
 customer_name text not null default '',
 registration_number text not null default '',
 kind text not null check(kind in ('advisor_quote','callback_review','sold_vehicle','do_not_call','service_record_dispute')),
 status text not null default 'pending' check(status in ('pending','completed','dismissed')),
 assigned_to uuid references auth.users(id) on delete set null,
 requested_at timestamptz,
 details text not null default '' check(char_length(details)<=2000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint crm_voice_actions_unique_call_kind unique(call_record_id,kind)
);
create index if not exists crm_voice_actions_pending_dealer on public.crm_voice_actions(dealership_id,status,created_at desc);

create table if not exists public.crm_vehicle_outreach_suppressions (
 id uuid primary key default gen_random_uuid(),
 dealership_id uuid not null references public.dealerships(id) on delete cascade,
 mobile text not null check(mobile ~ '^\\+?[1-9][0-9]{7,14}$'),
 registration_number text not null check(char_length(registration_number) between 4 and 30),
 reason text not null default 'sold_vehicle' check(reason in ('sold_vehicle','ownership_disputed')),
 source_call_record_id uuid references public.voice_call_records(id) on delete set null,
 created_at timestamptz not null default now(),
 constraint crm_vehicle_outreach_suppressions_unique unique(dealership_id,mobile,registration_number)
);
create index if not exists crm_vehicle_outreach_suppressions_dealer on public.crm_vehicle_outreach_suppressions(dealership_id,mobile);

alter table public.crm_voice_actions enable row level security;
alter table public.crm_vehicle_outreach_suppressions enable row level security;
drop policy if exists crm_voice_actions_read on public.crm_voice_actions;
create policy crm_voice_actions_read on public.crm_voice_actions for select to authenticated
 using (public.frontier_password_setup_complete() and
  ((select auth.uid())='5bd78ada-44f5-4045-a9fb-75c9dad69893'::uuid
  or exists (select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.dealership_id=crm_voice_actions.dealership_id)));
drop policy if exists crm_vehicle_suppressions_read on public.crm_vehicle_outreach_suppressions;
create policy crm_vehicle_suppressions_read on public.crm_vehicle_outreach_suppressions for select to authenticated
 using (public.frontier_password_setup_complete() and
  ((select auth.uid())='5bd78ada-44f5-4045-a9fb-75c9dad69893'::uuid
  or exists (select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.dealership_id=crm_vehicle_outreach_suppressions.dealership_id)));
-- Non-public provider actions: only the signed webhook / privileged synchronization service can create them.
revoke all on public.crm_voice_actions,public.crm_vehicle_outreach_suppressions from public,anon,authenticated;
grant select on public.crm_voice_actions,public.crm_vehicle_outreach_suppressions to authenticated;
