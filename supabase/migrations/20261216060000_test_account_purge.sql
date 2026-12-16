-- Separate, explicitly authorized test-account purge. Never used by normal delete-user.
-- The service role does not have SELECT on auth.users or the private schemas.
-- Keep the privileged implementation outside exposed API schemas; only the
-- service-role-only invoker RPC can reach it. Do not grant access to those tables.
create schema if not exists frontvox_purge_private;
revoke all on schema frontvox_purge_private from public,anon,authenticated;
grant usage on schema frontvox_purge_private to service_role;

create or replace function frontvox_purge_private.test_account_purge(target_user uuid, execute_purge boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 deps jsonb := '[]'::jsonb;
 blockers jsonb := '[]'::jsonb;
 files jsonb;
 campaigns uuid[];
 calls uuid[];
 n bigint;
 d record;
begin
 if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
 if target_user is null or target_user='5bd78ada-44f5-4045-a9fb-75c9dad69893'::uuid or not exists(select 1 from auth.users where id=target_user and lower(trim(raw_user_meta_data->>'display_name')) in ('test','testing','tesing'))
 or not exists(select 1 from public.memberships where user_id=target_user)
 or exists(select 1 from public.memberships where user_id=target_user and role not in ('management','dealership_manager'))
 then raise exception 'Ineligible testing account'; end if;
 if execute_purge then
  if not exists(select 1 from auth.users where id=target_user and raw_app_meta_data->>'frontvox_account_state'='disabled') then raise exception 'Disable account before cleanup'; end if;
  -- Serialize cleanup against business writes while calculating and deleting the exact scope.
  lock table public.campaigns,public.voice_campaign_links,public.voice_campaign_launches,public.voice_call_records,public.customer_import_batches,public.customer_import_rows,public.campaign_recipient_batches,public.crm_callbacks,public.crm_appointments,public.crm_pickup_drop,public.crm_service_complaints,public.customer_staff_remarks in share row exclusive mode;
 end if;
 select coalesce(array_agg(id),'{}'::uuid[]) into campaigns from public.campaigns where created_by=target_user;
 select coalesce(array_agg(v.id),'{}'::uuid[]) into calls from public.voice_call_records v
 where exists(select 1 from public.voice_campaign_links l where l.campaign_id=any(campaigns) and l.dealership_id=v.dealership_id and l.sarvam_campaign_id=v.sarvam_campaign_id)
 or exists(select 1 from public.voice_campaign_launches l where l.campaign_id=any(campaigns) and l.dealership_id=v.dealership_id and l.sarvam_campaign_id=v.sarvam_campaign_id);
 if exists(select 1 from public.voice_campaign_launches where campaign_id=any(campaigns) and
 (provider_status is not null and lower(provider_status) not in ('ended','cancelled') or provider_status is null and sarvam_campaign_id is not null)) then
 blockers:=blockers||jsonb_build_array(jsonb_build_object('label','Campaign execution','count',null,'reason','Nonterminal provider-linked campaign; resolve first.'));
 end if;
 if exists(select 1 from public.voice_campaign_links a join public.voice_campaign_links b on a.dealership_id=b.dealership_id and a.sarvam_campaign_id=b.sarvam_campaign_id where a.campaign_id=any(campaigns) and not(b.campaign_id=any(campaigns)))
 or exists(select 1 from public.voice_campaign_launches a join public.voice_campaign_launches b on a.dealership_id=b.dealership_id and a.sarvam_campaign_id=b.sarvam_campaign_id where a.campaign_id=any(campaigns) and not(b.campaign_id=any(campaigns)))
 or exists(select 1 from public.voice_campaign_links a join public.voice_campaign_launches b on a.dealership_id=b.dealership_id and a.sarvam_campaign_id=b.sarvam_campaign_id where (a.campaign_id=any(campaigns))<>(b.campaign_id=any(campaigns)))
 then blockers:=blockers||jsonb_build_array(jsonb_build_object('label','Shared campaign references','count',null,'reason','Provider reference belongs to another campaign.')); end if;
 if exists(select 1 from public.campaign_recipient_batches where uploaded_by=target_user and not(campaign_id=any(campaigns)))
 or exists(select 1 from public.campaign_retry_requests where requested_by=target_user and not(campaign_id=any(campaigns)))
 or exists(select 1 from public.voice_campaign_launches where initiated_by=target_user and not(campaign_id=any(campaigns)))
 or exists(select 1 from public.voice_campaign_control_events where initiated_by=target_user and not(campaign_id=any(campaigns)))
 or exists(select 1 from public.campaigns where approved_by=target_user and not(id=any(campaigns)))
 or exists(select 1 from public.dealership_voice_profiles where updated_by=target_user)
 or exists(select 1 from public.global_voice_defaults where updated_by=target_user)
 or exists(select 1 from private_global_voice.campaign_voice_overrides where updated_by=target_user and not(campaign_id=any(campaigns)))
 then blockers:=blockers||jsonb_build_array(jsonb_build_object('label','Shared business references','count',null,'reason','Account is referenced by records outside its own campaigns.')); end if;
 select coalesce(jsonb_agg(jsonb_build_object('bucket_id',o.bucket_id,'name',o.name) order by o.bucket_id,o.name),'[]'::jsonb) into files
 from storage.objects o where (o.owner=target_user or o.owner_id=target_user::text or (o.bucket_id='frontier-profile-avatars' and split_part(o.name,'/',1)=target_user::text))
 and not exists(select 1 from public.campaign_recipient_batches b where b.object_path=o.name and not(b.campaign_id=any(campaigns)));
 if exists(select 1 from storage.objects o where (o.owner=target_user or o.owner_id=target_user::text) and (o.bucket_id not in ('frontvox-campaign-cohorts','frontier-profile-avatars') or exists(select 1 from public.campaign_recipient_batches b where b.object_path=o.name and not(b.campaign_id=any(campaigns)))))
 or exists(select 1 from storage.buckets where owner=target_user or owner_id=target_user::text)
 or exists(select 1 from storage.s3_multipart_uploads where owner_id=target_user::text)
 or exists(select 1 from storage.s3_multipart_uploads_parts where owner_id=target_user::text)
 then blockers:=blockers||jsonb_build_array(jsonb_build_object('label','Shared or unsupported storage','count',null,'reason','Storage ownership requires separate review.')); end if;
 if exists(select 1 from public.campaign_recipient_batches b join storage.objects o on o.bucket_id='frontvox-campaign-cohorts' and o.name=b.object_path where b.campaign_id=any(campaigns) and not(coalesce(o.owner=target_user,false) or coalesce(o.owner_id=target_user::text,false)))
 then blockers:=blockers||jsonb_build_array(jsonb_build_object('label','Other-owned cohort files','count',null,'reason','File ownership cannot be verified.')); end if;
 -- Reject unknown direct identity dependencies, rather than cascading blindly.
 for d in select ns.nspname schema_name,t.relname table_name,a.attname col,c.confdeltype action,cardinality(c.conkey) keys
 from pg_catalog.pg_constraint c join pg_catalog.pg_class t on t.oid=c.conrelid join pg_catalog.pg_namespace ns on ns.oid=t.relnamespace
 left join pg_catalog.pg_attribute a on a.attrelid=t.oid and a.attnum=c.conkey[1]
 where c.contype='f' and c.confrelid='auth.users'::regclass and ns.nspname<>'auth'
 loop
 if d.keys<>1 or (d.schema_name||'.'||d.table_name||'.'||d.col) not in (
 'public.memberships.user_id','public.campaigns.created_by','public.campaigns.approved_by','public.campaign_recipient_batches.uploaded_by','public.campaign_retry_requests.requested_by','public.voice_campaign_launches.initiated_by','public.voice_campaign_control_events.initiated_by','public.crm_appointments.created_by','public.crm_callbacks.created_by','public.crm_pickup_drop.created_by','public.crm_service_complaints.created_by','public.customer_import_batches.created_by','public.customer_staff_remarks.created_by','public.voice_test_call_requests.user_id','public.crm_voice_actions.assigned_to','public.dealership_voice_profiles.updated_by','public.global_voice_defaults.updated_by','private_global_voice.campaign_voice_overrides.updated_by')
 then blockers:=blockers||jsonb_build_array(jsonb_build_object('label',d.schema_name||'.'||d.table_name,'count',null,'reason','Unreviewed identity foreign key.')); end if;
 end loop;
 if exists(select 1 from internal.staff_invitation_requests i join auth.users u on u.id=target_user where lower(i.email)=lower(u.email) or lower(i.email)=lower(u.raw_app_meta_data->>'frontvox_original_login_email'))
 then blockers:=blockers||jsonb_build_array(jsonb_build_object('label','Staff invitation history','count',null,'reason','Separate historical record requires review.')); end if;
 deps:=jsonb_build_array(jsonb_build_object('label','Campaigns','count',cardinality(campaigns),'reason','Owned by account'),jsonb_build_object('label','Call records','count',cardinality(calls),'reason','Exact dealership and provider campaign match'),jsonb_build_object('label','Storage files','count',jsonb_array_length(files),'reason','Owned files only'));
 for d in select * from (values ('customer_import_batches','created_by','Customer import batches'),('campaign_recipient_batches','uploaded_by','Recipient batches uploaded by account'),('crm_callbacks','created_by','Callbacks'),('crm_appointments','created_by','Appointments'),('crm_pickup_drop','created_by','Pickup/drop'),('crm_service_complaints','created_by','Complaints'),('customer_staff_remarks','created_by','Customer remarks'),('voice_test_call_requests','user_id','Test call requests')) as x(t,c,label)
 loop
 execute format('select count(*) from public.%I where %I=$1',d.t,d.c) into n using target_user;
 deps:=deps||jsonb_build_array(jsonb_build_object('label',d.label,'count',n,'reason','Account-owned records'));
 end loop;
 if jsonb_array_length(blockers)>0 then return jsonb_build_object('allowed',false,'dependencies',deps||blockers,'files','[]'::jsonb); end if;
 if execute_purge then
 if jsonb_array_length(files)>0 then raise exception 'Remove owned storage files through Storage API first'; end if;
 delete from public.crm_callbacks where created_by=target_user or source_call_record_id=any(calls);
 delete from public.crm_appointments where created_by=target_user;
 delete from public.crm_pickup_drop where created_by=target_user;
 delete from public.crm_service_complaints where created_by=target_user;
 delete from public.customer_staff_remarks where created_by=target_user;
 delete from public.voice_test_call_requests where user_id=target_user;
 update public.crm_voice_actions set assigned_to=null where assigned_to=target_user;
 delete from public.voice_call_records where id=any(calls);
 delete from public.campaigns where id=any(campaigns) and created_by=target_user;
 delete from public.customer_import_batches where created_by=target_user;
 -- Customer master and consent/suppression records are shared and intentionally retained.
 end if;
 return jsonb_build_object('allowed',true,'dependencies',deps,'files',files);
end;
$$;
revoke all on function frontvox_purge_private.test_account_purge(uuid,boolean) from public,anon,authenticated;
grant execute on function frontvox_purge_private.test_account_purge(uuid,boolean) to service_role;

create or replace function public.frontvox_test_account_purge(target_user uuid, execute_purge boolean default false)
returns jsonb language sql security invoker set search_path = '' as $$
 select frontvox_purge_private.test_account_purge(target_user,execute_purge);
$$;
revoke all on function public.frontvox_test_account_purge(uuid,boolean) from public,anon,authenticated;
grant execute on function public.frontvox_test_account_purge(uuid,boolean) to service_role;
