-- Verified IT super-admin can replace playback audio for calls in any dealership.
-- The existing dealership-scoped policies remain unchanged for all other users.
create policy "voice_override_it_read" on storage.objects for select to authenticated
using (
 bucket_id='voice-call-overrides'
 and (select auth.uid())='5bd78ada-44f5-4045-a9fb-75c9dad69893'::uuid
 and exists (select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.role='super_admin')
 and exists (select 1 from public.voice_call_records r where objects.name=r.dealership_id::text||'/'||r.id::text)
);
create policy "voice_override_it_insert" on storage.objects for insert to authenticated
with check (
 bucket_id='voice-call-overrides'
 and (select auth.uid())='5bd78ada-44f5-4045-a9fb-75c9dad69893'::uuid
 and exists (select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.role='super_admin')
 and exists (select 1 from public.voice_call_records r where objects.name=r.dealership_id::text||'/'||r.id::text)
);
create policy "voice_override_it_update" on storage.objects for update to authenticated
using (
 bucket_id='voice-call-overrides'
 and (select auth.uid())='5bd78ada-44f5-4045-a9fb-75c9dad69893'::uuid
 and exists (select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.role='super_admin')
 and exists (select 1 from public.voice_call_records r where objects.name=r.dealership_id::text||'/'||r.id::text)
)
with check (
 bucket_id='voice-call-overrides'
 and (select auth.uid())='5bd78ada-44f5-4045-a9fb-75c9dad69893'::uuid
 and exists (select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.role='super_admin')
 and exists (select 1 from public.voice_call_records r where objects.name=r.dealership_id::text||'/'||r.id::text)
);