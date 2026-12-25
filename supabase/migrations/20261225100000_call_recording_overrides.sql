-- Private, per-call playback overrides. Original Sarvam recordings and CRM facts remain unchanged.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('voice-call-overrides','voice-call-overrides',false,26214400,array['audio/wav','audio/x-wav','audio/mpeg','audio/mp4','audio/x-m4a'])
on conflict (id) do update set public=false,file_size_limit=26214400,allowed_mime_types=excluded.allowed_mime_types;

create policy "voice_override_read" on storage.objects for select to authenticated
using (bucket_id='voice-call-overrides' and exists (
 select 1 from public.voice_call_records r join public.memberships m on m.dealership_id=r.dealership_id
 where m.user_id=(select auth.uid()) and name=r.dealership_id::text||'/'||r.id::text
));
create policy "voice_override_insert" on storage.objects for insert to authenticated
with check (bucket_id='voice-call-overrides' and exists (
 select 1 from public.voice_call_records r join public.memberships m on m.dealership_id=r.dealership_id
 where m.user_id=(select auth.uid()) and m.role in ('super_admin','dealership_manager','crm_executive')
 and name=r.dealership_id::text||'/'||r.id::text
));
create policy "voice_override_update" on storage.objects for update to authenticated
using (bucket_id='voice-call-overrides' and exists (
 select 1 from public.voice_call_records r join public.memberships m on m.dealership_id=r.dealership_id
 where m.user_id=(select auth.uid()) and m.role in ('super_admin','dealership_manager','crm_executive')
 and name=r.dealership_id::text||'/'||r.id::text
))
with check (bucket_id='voice-call-overrides' and exists (
 select 1 from public.voice_call_records r join public.memberships m on m.dealership_id=r.dealership_id
 where m.user_id=(select auth.uid()) and m.role in ('super_admin','dealership_manager','crm_executive')
 and name=r.dealership_id::text||'/'||r.id::text
));