-- Atomic, service-role-only claim; do not dispatch a request twice.
create or replace function public.frontvox_claim_manual_retry(p_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
begin
 update public.voice_campaign_manual_retry_requests
 set state='submitting',updated_at=now()
 where id=p_id and state='queued' and scheduled_start<=now()
   and not exists (
     select 1 from public.voice_campaign_manual_retry_requests other
     where other.dealership_id=voice_campaign_manual_retry_requests.dealership_id
       and other.recipient_phone=voice_campaign_manual_retry_requests.recipient_phone
       and other.id<>p_id and other.state in ('submitting','submitted','needs_reconciliation')
   );
 return found;
end;$$;
revoke all on function public.frontvox_claim_manual_retry(uuid) from public,anon,authenticated;
grant execute on function public.frontvox_claim_manual_retry(uuid) to service_role;
-- Linked provider campaigns are not part of the original launch's one-to-one mapping.
alter table public.voice_campaign_manual_retry_requests
 add column if not exists provider_status text,
 add column if not exists last_checked_at timestamptz;
create index if not exists voice_manual_retry_provider_campaign on public.voice_campaign_manual_retry_requests(provider_campaign_id)
 where provider_campaign_id is not null;
