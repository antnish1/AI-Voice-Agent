-- Kajal service complaints and auditable advisor handoffs.
-- Source facts are customer allegations; no unverified claim becomes a finding.
create table if not exists public.crm_service_complaints (
 id uuid primary key default gen_random_uuid(),
 dealership_id uuid not null references public.dealerships(id) on delete cascade,
 reference text unique not null default ('CMP-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
 request_key text not null,
 customer_name text not null check(length(btrim(customer_name)) between 2 and 150),
 mobile text not null check(mobile ~ '^[+]?[1-9][0-9]{7,14}$'),
 vehicle_registration_number text,
 category text not null check(category in ('service_quality','parts_not_replaced','staff_conduct','vehicle_damage','other')),
 details text not null check(length(btrim(details)) between 12 and 2000),
 status text not null default 'open' check(status in ('open','in_review','resolved','closed')),
 priority text not null default 'high' check(priority in ('low','medium','high')),
 advisor_followup_requested boolean not null default true,
 source text not null default 'voice_agent',
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(dealership_id, request_key)
);
create index if not exists crm_service_complaints_queue_idx on public.crm_service_complaints(dealership_id,status,created_at desc);
alter table public.crm_service_complaints enable row level security;
revoke all on public.crm_service_complaints from public,anon,authenticated;
grant all on public.crm_service_complaints to service_role;

create or replace function public.frontvox_record_service_followup(
 p_dealership_id uuid,
 p_created_by uuid,
 p_customer_name text,
 p_mobile text,
 p_vehicle_registration text,
 p_category text,
 p_details text,
 p_priority text,
 p_request_key text,
 p_requested_at timestamptz default null,
 p_need_advisor boolean default true
)
returns table(complaint_id uuid,complaint_reference text,callback_id uuid,duplicate_request boolean)
language plpgsql security definer set search_path='' as $$
declare v_complaint public.crm_service_complaints%rowtype; v_callback uuid; v_dup boolean:=false;
begin
 if not exists(select 1 from public.memberships m where m.user_id=p_created_by
  and m.dealership_id=p_dealership_id and m.role in ('super_admin','dealership_manager'))
 then raise exception 'UNAUTHORIZED_FOLLOWUP_ACTOR'; end if;
 if p_customer_name is null or length(btrim(p_customer_name)) not between 2 and 150
  or p_mobile is null or p_mobile !~ '^[+]?[1-9][0-9]{7,14}$'
  or p_category not in ('service_quality','parts_not_replaced','staff_conduct','vehicle_damage','other')
  or length(btrim(coalesce(p_details,''))) not between 12 and 2000
  or p_priority not in ('low','medium','high')
  or length(coalesce(p_request_key,'')) not between 12 and 128
 then raise exception 'INVALID_FOLLOWUP_INPUT'; end if;
 if p_requested_at is not null and p_requested_at<=now()
 then raise exception 'INVALID_FOLLOWUP_TIME'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_dealership_id::text||':'||p_request_key,0));
 select * into v_complaint from public.crm_service_complaints c where c.dealership_id=p_dealership_id and c.request_key=p_request_key limit 1;
 if found then
   v_dup:=true;
 else
   insert into public.crm_service_complaints(dealership_id,request_key,customer_name,mobile,
    vehicle_registration_number,category,details,priority,advisor_followup_requested,created_by)
   values(p_dealership_id,p_request_key,p_customer_name,p_mobile,
    nullif(upper(regexp_replace(coalesce(p_vehicle_registration,''),'[^A-Za-z0-9]','','g')),''),
    p_category,p_details,p_priority,p_need_advisor,p_created_by)
   returning * into v_complaint;
 end if;
 if p_need_advisor then
   select c.id into v_callback from public.crm_callbacks c
   where c.dealership_id=p_dealership_id and c.mobile=p_mobile
    and c.notes like 'Complaint '||v_complaint.reference||':%' limit 1;
   if v_callback is null then
     insert into public.crm_callbacks(dealership_id,customer_name,mobile,requested_at,status,priority,
       notes,source,created_by,callback_mode)
     values(p_dealership_id,p_customer_name,p_mobile,coalesce(p_requested_at,now()),'pending',p_priority,
       left('Complaint '||v_complaint.reference||
       case when p_requested_at is null then ': URGENT advisor follow-up requested; time NOT agreed; contact to arrange. ' else ': Customer preferred callback time recorded; NOT guaranteed. ' end ||
       'Customer allegation: '||p_details,2000),
       'manual',p_created_by,'human') returning id into v_callback;
   end if;
 end if;
 return query select v_complaint.id,v_complaint.reference,v_callback,v_dup;
end $$;
revoke all on function public.frontvox_record_service_followup(uuid,uuid,text,text,text,text,text,text,text,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.frontvox_record_service_followup(uuid,uuid,text,text,text,text,text,text,text,timestamptz,boolean) to service_role;
