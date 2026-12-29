-- Only failures before the first Sarvam HTTP request are automatically recoverable.
-- Keep campaign, recipient batch, configuration, and audit context intact.
create or replace function public.frontvox_reset_preprovider_launch(
 p_campaign uuid, p_dealer uuid, p_expected_updated_at timestamptz
) returns boolean
language plpgsql
set search_path = ''
as $$
declare l public.voice_campaign_launches%rowtype;
begin
 if auth.uid() is distinct from '5bd78ada-44f5-4045-a9fb-75c9dad69893'::uuid
    or not public.frontier_it_can_write(p_dealer) then
  raise exception 'Not authorized';
 end if;
 perform 1 from public.campaigns
  where id=p_campaign and dealership_id=p_dealer
  and status in ('DRAFT','PENDING_MANAGER_APPROVAL','PENDING','PAUSED','APPROVED')
  for update;
 if not found then raise exception 'Campaign not eligible for recovery'; end if;
 select * into l from public.voice_campaign_launches
  where campaign_id=p_campaign and dealership_id=p_dealer for update;
 if not found or l.state <> 'needs_reconciliation'
  or l.failure_stage is distinct from 'input_snapshot'
  or l.sarvam_campaign_id is not null or l.sarvam_cohort_id is not null
  or l.updated_at is distinct from p_expected_updated_at then
  raise exception 'Recovery preconditions changed; inspect again';
 end if;
 delete from public.voice_campaign_input_snapshots
  where campaign_id=p_campaign and dealership_id=p_dealer;
 delete from public.voice_campaign_launches
  where campaign_id=p_campaign and dealership_id=p_dealer
  and state='needs_reconciliation';
 return true;
end $$;
revoke all on function public.frontvox_reset_preprovider_launch(uuid,uuid,timestamptz) from public,anon;
grant execute on function public.frontvox_reset_preprovider_launch(uuid,uuid,timestamptz) to authenticated;