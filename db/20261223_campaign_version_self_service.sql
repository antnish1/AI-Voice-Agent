-- Authorized campaign edits synchronize the PSF profile; new versions reset voice verification.
CREATE OR REPLACE FUNCTION private_review_schedule.save_campaign_voice(p_campaign uuid, p_dealership uuid, p_agent text, p_version integer, p_connection text, p_caller text, p_expected jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c public.campaigns%rowtype; cfg jsonb; actual jsonb; proposed jsonb;
begin
 if auth.uid() is null or not public.frontier_it_can_write(p_dealership) or not exists(select 1 from auth.users where id=auth.uid() and coalesce(raw_app_meta_data->>'frontvox_account_state','active')='active' and (banned_until is null or banned_until<=now())) then raise exception 'Not authorized';end if;
 if coalesce(p_agent,'') !~ '^[A-Za-z0-9_.-]{3,200}$' or coalesce(p_version,0)<1 or coalesce(p_connection,'') !~ '^[A-Za-z0-9_.-]{3,200}$' or coalesce(p_caller,'') !~ '^[+][1-9][0-9]{7,14}$' then raise exception 'Invalid voice fields';end if;
 select * into c from public.campaigns where id=p_campaign and dealership_id=p_dealership and not historical_read_only for update;
 if not found or c.status not in ('DRAFT','PENDING','PENDING_MANAGER_APPROVAL','PAUSED','APPROVED') or exists(select 1 from public.voice_campaign_launches where campaign_id=p_campaign) then raise exception 'Campaign configuration is locked';end if;
 if not exists(select 1 from public.dealerships where id=p_dealership and is_active) then raise exception 'Dealership unavailable';end if;
 select configuration into cfg from public.campaign_draft_configs where campaign_id=p_campaign and dealership_id=p_dealership for update;
 if not found then raise exception 'Campaign configuration missing';end if;
 actual:=jsonb_build_object('agentId',coalesce(cfg->>'agent_label',''),'version',coalesce(cfg->>'agent_version_label',''),'connectionId',coalesce(cfg->>'telephony_label',''),'callerNumber',coalesce(cfg->>'outgoing_number_label',''));
 if actual is distinct from p_expected then raise exception 'Voice configuration changed; refresh';end if;
 if cfg->>'campaign_type'='PSF' then
  if not exists(select 1 from public.campaign_voice_type_profiles p where p.dealership_id=p_dealership and p.campaign_type='PSF' and p.active and p.agent_id=p_agent and p.connection_id=p_connection and p.caller_number=p_caller) then raise exception 'PSF agent and caller must match approved dealership profile';end if;
  update public.campaign_voice_type_profiles set app_version=p_version,intro_personalization_verified=case when app_version=p_version then intro_personalization_verified else false end,updated_at=now() where dealership_id=p_dealership and campaign_type='PSF';
 end if;
 proposed:=jsonb_build_object('agentId',p_agent,'version',p_version::text,'connectionId',p_connection,'callerNumber',p_caller);
 insert into private_global_voice.campaign_voice_overrides(campaign_id,dealership_id,agent_id,app_version,connection_id,caller_number,updated_by)
 values(p_campaign,p_dealership,p_agent,p_version,p_connection,p_caller,auth.uid())
 on conflict(campaign_id) do update set agent_id=excluded.agent_id,app_version=excluded.app_version,connection_id=excluded.connection_id,caller_number=excluded.caller_number,updated_by=excluded.updated_by,updated_at=now();
 update public.campaign_draft_configs set configuration=configuration where campaign_id=p_campaign and dealership_id=p_dealership;
 if c.status='APPROVED' and actual is distinct from proposed then update public.campaigns set status='PAUSED',approved_by=null,approved_at=null where id=p_campaign;end if;
end $function$
;
