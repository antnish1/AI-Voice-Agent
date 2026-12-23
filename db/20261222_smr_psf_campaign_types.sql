-- Add a separate, dealership-scoped PSF voice profile without changing Kajal SMR defaults.
-- Review and apply to Supabase before publishing the matching web application.
begin;
create table if not exists public.campaign_voice_type_profiles (
 dealership_id uuid not null references public.dealerships(id),
 campaign_type text not null check (campaign_type='PSF'),
 agent_id text not null check (agent_id ~ '^[A-Za-z0-9_.-]{3,200}$'),
 app_version integer not null check (app_version>0),
 connection_id text not null check (connection_id ~ '^[A-Za-z0-9_.-]{3,200}$'),
 caller_number text not null check (caller_number ~ '^[+][1-9][0-9]{7,14}$'),
 active boolean not null default false,
 intro_personalization_verified boolean not null default false,
 updated_at timestamptz not null default now(),
 primary key(dealership_id,campaign_type)
);
alter table public.campaign_voice_type_profiles enable row level security;
revoke all on public.campaign_voice_type_profiles from public,anon,authenticated;
grant select on public.campaign_voice_type_profiles to authenticated;
create policy campaign_voice_type_profiles_read on public.campaign_voice_type_profiles
 for select to authenticated using (
  exists(select 1 from public.memberships m where m.user_id=(select auth.uid()) and
   (m.dealership_id=campaign_voice_type_profiles.dealership_id or m.role='super_admin'))
 );
-- Configuration writes are restricted to Supabase-admin migrations, not the campaign request.
insert into public.campaign_voice_type_profiles(dealership_id,campaign_type,agent_id,app_version,connection_id,caller_number,active)
 select d.id,'PSF','PSF-KIA-7061c807-0b27',23,g.connection_id,g.caller_number,g.active
 from public.dealerships d cross join public.global_voice_defaults g
 where d.name ~* '(^|[^A-Za-z])Kia([^A-Za-z]|$)' and g.singleton and g.active
 on conflict(dealership_id,campaign_type) do nothing;

create or replace function private_global_voice.apply_draft_defaults() returns trigger
language plpgsql security definer set search_path='' as $$
declare p public.global_voice_defaults%rowtype;
 o private_global_voice.campaign_voice_overrides%rowtype;
 psf public.campaign_voice_type_profiles%rowtype;
begin
 if tg_op='UPDATE' and exists(select 1 from public.voice_campaign_launches where campaign_id=new.campaign_id) then return new; end if;
 if exists(select 1 from public.campaigns where id=new.campaign_id and historical_read_only) then return new;end if;
 if new.configuration->>'campaign_type'='PSF' then
  select * into psf from public.campaign_voice_type_profiles where dealership_id=new.dealership_id and campaign_type='PSF' and active=true;
  if not found then raise exception 'PSF voice profile is not active for this dealership';end if;
  new.configuration:=new.configuration||jsonb_build_object(
   'voice_override',true,'agent_label',psf.agent_id,'agent_version_label',psf.app_version::text,
   'telephony_label',psf.connection_id,'outgoing_number_label',psf.caller_number);
  return new;
 end if;
 -- Legacy and explicitly typed SMR campaigns retain their current Kajal routing.
 new.configuration:=new.configuration-'voice_override';
 select * into o from private_global_voice.campaign_voice_overrides where campaign_id=new.campaign_id and dealership_id=new.dealership_id;
 if found then
  new.configuration:=new.configuration||jsonb_build_object(
   'voice_override',true,'agent_label',o.agent_id,'agent_version_label',o.app_version::text,
   'telephony_label',o.connection_id,'outgoing_number_label',o.caller_number);
  return new;
 end if;
 select * into p from public.global_voice_defaults where singleton=true;
 if found then new.configuration:=new.configuration||jsonb_build_object(
  'agent_label',case when p.active then p.agent_id else '' end,
  'agent_version_label',case when p.active then p.app_version::text else '' end,
  'telephony_label',case when p.active then p.connection_id else '' end,
  'outgoing_number_label',case when p.active then p.caller_number else '' end);
 end if;
 return new;
end $$;
revoke all on function private_global_voice.apply_draft_defaults() from public,anon,authenticated;

create or replace function private_global_voice.guard_launch() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not exists(
  select 1 from public.global_voice_defaults p
  join public.campaign_draft_configs cfg on cfg.campaign_id=new.campaign_id and cfg.dealership_id=new.dealership_id
  left join private_global_voice.campaign_voice_overrides o on o.campaign_id=cfg.campaign_id and o.dealership_id=cfg.dealership_id
  left join public.campaign_voice_type_profiles psf on psf.dealership_id=cfg.dealership_id and psf.campaign_type='PSF'
  where p.singleton and p.active and (
   (cfg.configuration->>'campaign_type'='PSF' and psf.active and
    cfg.configuration->>'agent_label'=psf.agent_id and cfg.configuration->>'agent_version_label'=psf.app_version::text and
    cfg.configuration->>'telephony_label'=psf.connection_id and cfg.configuration->>'outgoing_number_label'=psf.caller_number)
   or
   (coalesce(cfg.configuration->>'campaign_type','SMR')='SMR' and (
    (o.campaign_id is null and cfg.configuration->>'voice_override' is distinct from 'true' and
     cfg.configuration->>'agent_label'=p.agent_id and cfg.configuration->>'agent_version_label'=p.app_version::text and
     cfg.configuration->>'telephony_label'=p.connection_id and cfg.configuration->>'outgoing_number_label'=p.caller_number)
    or
    (o.campaign_id is not null and cfg.configuration->>'voice_override'='true' and
     cfg.configuration->>'agent_label'=o.agent_id and cfg.configuration->>'agent_version_label'=o.app_version::text and
     cfg.configuration->>'telephony_label'=o.connection_id and cfg.configuration->>'outgoing_number_label'=o.caller_number)
   ))
  )
 ) then raise exception 'Campaign type voice profile changed or inactive';end if;
 return new;
end $$;
revoke all on function private_global_voice.guard_launch() from public,anon,authenticated;
commit;
