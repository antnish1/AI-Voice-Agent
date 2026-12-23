-- Aggregate directory counts in Postgres instead of transferring all calls and callbacks.
-- SECURITY INVOKER preserves existing row-level security policies.
create or replace function public.crm_customer_directory_metrics(p_dealership_id uuid default null)
returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
 select jsonb_build_object(
 'total',(select count(*) from public.customers c where p_dealership_id is null or c.dealership_id=p_dealership_id),
 'active',(select count(*) from public.customers c where (p_dealership_id is null or c.dealership_id=p_dealership_id) and c.consent_status='verified' and c.do_not_call=false),
 'contacted',(select count(distinct r.customer_id) from public.voice_call_records r where (p_dealership_id is null or r.dealership_id=p_dealership_id) and r.status='answered' and r.customer_id is not null),
 'followup',(select count(distinct b.customer_id) from public.crm_callbacks b where (p_dealership_id is null or b.dealership_id=p_dealership_id) and b.status in ('pending','requested','scheduled') and b.customer_id is not null)
 ) $$;
revoke all on function public.crm_customer_directory_metrics(uuid) from public;
grant execute on function public.crm_customer_directory_metrics(uuid) to authenticated;
