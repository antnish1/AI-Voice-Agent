-- Persist the exact retry selection; never rewrite the original campaign.
alter table public.voice_campaign_manual_retry_requests
 add column if not exists retry_agent_id text,
 add column if not exists retry_agent_version integer check(retry_agent_version > 0),
 add column if not exists retry_batch_id uuid,
 add column if not exists retry_ready_for_dispatch boolean not null default true;
update public.voice_campaign_manual_retry_requests r
 set retry_agent_id=s.agent_id,retry_agent_version=s.agent_version
 from public.voice_campaign_input_snapshots s
 where r.campaign_id=s.campaign_id and r.dealership_id=s.dealership_id
 and r.retry_agent_id is null and r.retry_agent_version is null
 and s.agent_id is not null and s.agent_version > 0;
alter table public.voice_campaign_manual_retry_requests
 add constraint voice_retry_version_pair check ((retry_agent_id is null)=(retry_agent_version is null));
create index if not exists voice_retry_batch_idx on public.voice_campaign_manual_retry_requests(retry_batch_id) where retry_batch_id is not null;
create unique index if not exists voice_retry_provider_recipient_idx on public.voice_campaign_manual_retry_requests(provider_campaign_id,recipient_phone) where provider_campaign_id is not null;

create or replace function public.frontvox_pin_manual_retry_selection()
returns trigger language plpgsql set search_path=public as $$
begin
 if old.retry_agent_id is distinct from new.retry_agent_id or
    old.retry_agent_version is distinct from new.retry_agent_version or
    old.retry_batch_id is distinct from new.retry_batch_id then
  raise exception 'Retry agent selection is immutable';
 end if;
 return new;
end;$$;
drop trigger if exists voice_retry_pin_selection on public.voice_campaign_manual_retry_requests;
create trigger voice_retry_pin_selection before update on public.voice_campaign_manual_retry_requests
 for each row execute function public.frontvox_pin_manual_retry_selection();

-- Claim an entire compatible batch atomically. The advisory lock serializes
-- capacity checks across overlapping cron runs. Legacy rows remain singleton.
create or replace function public.frontvox_claim_manual_retry_batch(p_id uuid)
returns setof public.voice_campaign_manual_retry_requests
language plpgsql security definer set search_path=public as $$
declare leader public.voice_campaign_manual_retry_requests%rowtype;
begin
 perform pg_advisory_xact_lock(7292601);
 select * into leader from public.voice_campaign_manual_retry_requests
 where id=p_id and state='queued' and retry_ready_for_dispatch and scheduled_start<=now()+interval '5 minutes';
 if not found then return; end if;
 -- Bound CRM retry campaigns in flight, including uncertain reservations.
 -- Sarvam may additionally enforce a workspace-wide limit.
 if (select count(distinct coalesce(provider_campaign_id,retry_batch_id::text,id::text))
     from public.voice_campaign_manual_retry_requests
     where state in ('submitting','submitted') or
      (state='needs_reconciliation' and (provider_campaign_id is not null or exists (
       select 1 from public.voice_campaign_manual_retry_events e where e.retry_request_id=voice_campaign_manual_retry_requests.id and e.event_type='provider_create_started'
      )))) >= 5 then return; end if;
 return query update public.voice_campaign_manual_retry_requests r
 set state='submitting',updated_at=now()
 where r.state='queued' and r.retry_ready_for_dispatch and r.scheduled_start<=now()+interval '5 minutes'
 and (r.id=leader.id or (leader.retry_batch_id is not null and r.retry_batch_id=leader.retry_batch_id))
 and r.campaign_id=leader.campaign_id and r.dealership_id=leader.dealership_id
 and r.retry_agent_id is not distinct from leader.retry_agent_id
 and r.retry_agent_version is not distinct from leader.retry_agent_version
 and r.scheduled_start=leader.scheduled_start and r.attempts=leader.attempts
 and r.interval_minutes=leader.interval_minutes
 returning r.*;
end;$$;
revoke all on function public.frontvox_claim_manual_retry_batch(uuid) from public,anon,authenticated;
grant execute on function public.frontvox_claim_manual_retry_batch(uuid) to service_role;
