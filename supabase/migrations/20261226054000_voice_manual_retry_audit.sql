create table if not exists public.voice_campaign_manual_retry_requests (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.campaigns(id),
 dealership_id uuid not null,
 recipient_phone text not null,
 source_call_id uuid not null references public.voice_call_records(id),
 requested_by uuid not null,
 attempts integer not null check(attempts between 1 and 5),
 interval_minutes integer not null check(interval_minutes between 5 and 1440),
 scheduled_start timestamptz not null,
 state text not null default 'queued' check(state in ('queued','submitting','submitted','completed','cancelled','failed','needs_reconciliation')),
 provider_campaign_id text,
 provider_cohort_id text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index if not exists voice_manual_retry_one_open_per_recipient on public.voice_campaign_manual_retry_requests (dealership_id,recipient_phone) where state in ('queued','submitting','submitted','needs_reconciliation');
create index if not exists voice_manual_retry_campaign on public.voice_campaign_manual_retry_requests(campaign_id,created_at desc);
alter table public.voice_campaign_manual_retry_requests enable row level security;
revoke all on public.voice_campaign_manual_retry_requests from public,anon,authenticated;
grant select,insert,update on public.voice_campaign_manual_retry_requests to service_role;
create table if not exists public.voice_campaign_manual_retry_events (
 id bigint generated always as identity primary key,
 retry_request_id uuid not null references public.voice_campaign_manual_retry_requests(id),
 event_type text not null,
 actor_id uuid,
 detail jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists voice_manual_retry_events_request on public.voice_campaign_manual_retry_events(retry_request_id,created_at);
alter table public.voice_campaign_manual_retry_events enable row level security;
revoke all on public.voice_campaign_manual_retry_events from public,anon,authenticated;
grant select,insert on public.voice_campaign_manual_retry_events to service_role;
