-- Immutable server-only snapshot of the exact cohort user inputs prepared for Sarvam.
-- Apply and verify this migration before deploying the matching launch route.
-- Contains customer personal data: no anon/authenticated grants or RLS policies.
begin;
create table if not exists public.voice_campaign_input_snapshots (
 campaign_id uuid primary key references public.campaigns(id) on delete cascade,
 dealership_id uuid not null references public.dealerships(id) on delete cascade,
 agent_id text not null,
 agent_version integer not null check (agent_version > 0),
 source_csv_sha256 text not null check (source_csv_sha256 ~ '^[a-f0-9]{64}$'),
 payload_sha256 text not null check (payload_sha256 ~ '^[a-f0-9]{64}$'),
 recipient_count integer not null check (recipient_count between 1 and 250),
 payload jsonb not null check (jsonb_typeof(payload)='array'),
 created_at timestamptz not null default now()
);
create index if not exists voice_campaign_input_snapshots_dealer on public.voice_campaign_input_snapshots (dealership_id,created_at desc);
alter table public.voice_campaign_input_snapshots enable row level security;
revoke all on public.voice_campaign_input_snapshots from public,anon,authenticated;
grant select,insert on public.voice_campaign_input_snapshots to service_role;
-- Reject updates/deletes (even when a privileged client accidentally issues them).
-- Removal remains via the campaign foreign-key cascade subject to controlled deletion.
create or replace function public.frontvox_forbid_input_snapshot_mutation()
returns trigger language plpgsql set search_path='' as $$
begin raise exception 'Campaign input snapshots are immutable'; end; $$;
drop trigger if exists frontvox_immutable_campaign_inputs on public.voice_campaign_input_snapshots;
create trigger frontvox_immutable_campaign_inputs before update on public.voice_campaign_input_snapshots
for each row execute function public.frontvox_forbid_input_snapshot_mutation();
commit;
