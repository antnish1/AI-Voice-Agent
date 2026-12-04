-- Global explicit no-more-calls requests must survive missing customer-master rows.
create table if not exists public.crm_contact_suppressions (
 id uuid primary key default gen_random_uuid(),
 dealership_id uuid not null references public.dealerships(id) on delete cascade,
 mobile text not null check(mobile ~ '^\\+?[1-9][0-9]{7,14}$'),
 reason text not null default 'explicit_opt_out' check(reason='explicit_opt_out'),
 source_call_record_id uuid references public.voice_call_records(id) on delete set null,
 created_at timestamptz not null default now(),
 constraint crm_contact_suppressions_unique unique(dealership_id,mobile)
);
create index if not exists crm_contact_suppressions_dealer on public.crm_contact_suppressions(dealership_id,mobile);
alter table public.crm_contact_suppressions enable row level security;
drop policy if exists crm_contact_suppressions_read on public.crm_contact_suppressions;
create policy crm_contact_suppressions_read on public.crm_contact_suppressions
 for select to authenticated using(public.frontier_password_setup_complete() and
 ((select auth.uid())='5bd78ada-44f5-4045-a9fb-75c9dad69893'::uuid or
 exists(select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.dealership_id=crm_contact_suppressions.dealership_id)));
revoke all on public.crm_contact_suppressions from public,anon,authenticated;
grant select on public.crm_contact_suppressions to authenticated;
