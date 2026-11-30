-- Campaign-specific voice settings. Apply before deploying matching application.
begin;
create table if not exists private_global_voice.campaign_voice_overrides (
 campaign_id uuid primary key references public.campaigns(id) on delete cascade,
 dealership_id uuid not null references public.dealerships(id),
 agent_id text not null check(agent_id ~ '^[A-Za-z0-9_.-]{3,200}$'),
 app_version integer not null check(app_version>0),
 connection_id text not null check(connection_id ~ '^[A-Za-z0-9_.-]{3,200}$'),
 caller_number text not null check(caller_number ~ '^[+][1-9][0-9]{7,14}$'),
 updated_by uuid not null references auth.users(id),
 updated_at timestamptz not null default now()
);
alter table private_global_voice.campaign_voice_overrides enable row level security;
revoke all on private_global_voice.campaign_voice_overrides from public,anon,authenticated;
create or replace function private_global_voice.apply_draft_defaults() returns trigger language plpgsql security definer set search_path='' as $$
declare p public.global_voice_defaults%rowtype; o private_global_voice.campaign_voice_overrides%rowtype;
begin
 if tg_op='UPDATE' and exists(select 1 from public.voice_campaign_launches where campaign_id=new.campaign_id) then return new;end if;
 if exists(select 1 from public.campaigns where id=new.campaign_id and historical_read_only) then return new;end if;
 new.configuration:=new.configuration-'voice_override';
 select * into o from private_global_voice.campaign_voice_overrides where campaign_id=new.campaign_id and dealership_id=new.dealership_id;
 if found then
  new.configuration:=new.configuration||jsonb_build_object('voice_override',true,'agent_label',o.agent_id,'agent_version_label',o.app_version::text,'telephony_label',o.connection_id,'outgoing_number_label',o.caller_number);
  return new;
 end if;
 select * into p from public.global_voice_defaults where singleton=true;
 if found then new.configuration:=new.configuration||jsonb_build_object('agent_label',case when p.active then p.agent_id else '' end,'agent_version_label',case when p.active then p.app_version::text else '' end,'telephony_label',case when p.active then p.connection_id else '' end,'outgoing_number_label',case when p.active then p.caller_number else '' end);end if;
 return new;
end $$;
revoke all on function private_global_voice.apply_draft_defaults() from public,anon,authenticated;
create or replace function private_global_voice.guard_launch() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.global_voice_defaults p
 join public.campaign_draft_configs cfg on cfg.campaign_id=new.campaign_id and cfg.dealership_id=new.dealership_id
 left join private_global_voice.campaign_voice_overrides o on o.campaign_id=cfg.campaign_id and o.dealership_id=cfg.dealership_id
 where p.singleton and p.active and (
 (o.campaign_id is null and cfg.configuration->>'voice_override' is distinct from 'true' and cfg.configuration->>'agent_label'=p.agent_id and cfg.configuration->>'agent_version_label'=p.app_version::text and cfg.configuration->>'telephony_label'=p.connection_id and cfg.configuration->>'outgoing_number_label'=p.caller_number)
 or (o.campaign_id is not null and cfg.configuration->>'voice_override'='true' and cfg.configuration->>'agent_label'=o.agent_id and cfg.configuration->>'agent_version_label'=o.app_version::text and cfg.configuration->>'telephony_label'=o.connection_id and cfg.configuration->>'outgoing_number_label'=o.caller_number)
 )) then raise exception 'Voice configuration changed or inactive';end if;
 return new;
end $$;
revoke all on function private_global_voice.guard_launch() from public,anon,authenticated;
create or replace function private_review_schedule.save_campaign_voice(p_campaign uuid,p_dealership uuid,p_agent text,p_version integer,p_connection text,p_caller text,p_expected jsonb)
returns void language plpgsql security definer set search_path='' as $$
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
 proposed:=jsonb_build_object('agentId',p_agent,'version',p_version::text,'connectionId',p_connection,'callerNumber',p_caller);
 insert into private_global_voice.campaign_voice_overrides(campaign_id,dealership_id,agent_id,app_version,connection_id,caller_number,updated_by)
 values(p_campaign,p_dealership,p_agent,p_version,p_connection,p_caller,auth.uid())
 on conflict(campaign_id) do update set agent_id=excluded.agent_id,app_version=excluded.app_version,connection_id=excluded.connection_id,caller_number=excluded.caller_number,updated_by=excluded.updated_by,updated_at=now();
 update public.campaign_draft_configs set configuration=configuration where campaign_id=p_campaign and dealership_id=p_dealership;
 if c.status='APPROVED' and actual is distinct from proposed then update public.campaigns set status='PAUSED',approved_by=null,approved_at=null where id=p_campaign;end if;
end $$;
revoke all on function private_review_schedule.save_campaign_voice(uuid,uuid,text,integer,text,text,jsonb) from public,anon;
grant execute on function private_review_schedule.save_campaign_voice(uuid,uuid,text,integer,text,text,jsonb) to authenticated;
create or replace function public.frontvox_save_campaign_voice(p_campaign uuid,p_dealership uuid,p_agent text,p_version integer,p_connection text,p_caller text,p_expected jsonb) returns void language sql security invoker set search_path='' as $$ select private_review_schedule.save_campaign_voice(p_campaign,p_dealership,p_agent,p_version,p_connection,p_caller,p_expected); $$;
revoke all on function public.frontvox_save_campaign_voice(uuid,uuid,text,integer,text,text,jsonb) from public,anon;
grant execute on function public.frontvox_save_campaign_voice(uuid,uuid,text,integer,text,text,jsonb) to authenticated;
create or replace function private_review_schedule.refresh_voice(p_campaign uuid,p_missing_only boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.campaigns%rowtype; p public.global_voice_defaults%rowtype; cfg jsonb; fields jsonb;
begin
 if auth.uid() is distinct from '5bd78ada-44f5-4045-a9fb-75c9dad69893'::uuid or not exists(select 1 from auth.users where id=auth.uid() and lower(email)='it@insureit.in' and coalesce(raw_app_meta_data->>'frontvox_account_state','active')='active' and (banned_until is null or banned_until<=now())) or not exists(select 1 from public.memberships where user_id=auth.uid() and role='super_admin') then raise exception 'Not authorized'; end if;
select * into c from public.campaigns where id=p_campaign and not historical_read_only for update;
if not found or c.status not in ('DRAFT','PENDING','PENDING_MANAGER_APPROVAL','PAUSED','APPROVED') or exists(select 1 from public.voice_campaign_launches where campaign_id=p_campaign) then raise exception 'Campaign configuration is locked'; end if;
select configuration into cfg from public.campaign_draft_configs where campaign_id=p_campaign and dealership_id=c.dealership_id for update;
if not found then raise exception 'Campaign configuration missing'; end if;
if cfg->>'voice_override'='true' then return cfg;end if;
if p_missing_only and coalesce(cfg->>'agent_label','')<>'' and coalesce(cfg->>'agent_version_label','')<>'' and coalesce(cfg->>'telephony_label','')<>'' and coalesce(cfg->>'outgoing_number_label','')<>'' then return cfg; end if;
select * into p from public.global_voice_defaults where singleton=true and active=true;
if not found or coalesce(p.agent_id,'')='' or coalesce(p.connection_id,'')='' or coalesce(p.caller_number,'')='' or coalesce(p.app_version,0)<1 then raise exception 'Active global voice defaults unavailable'; end if;
fields:=jsonb_build_object('agent_label',p.agent_id,'agent_version_label',p.app_version::text,'telephony_label',p.connection_id,'outgoing_number_label',p.caller_number);
update public.campaign_draft_configs set configuration=cfg||fields where campaign_id=p_campaign and dealership_id=c.dealership_id;
return cfg||fields;
end $$;
commit;
