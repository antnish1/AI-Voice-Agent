-- V96: one unresolved issue per verified dealership+mobile+vehicle+category;
-- keep pre-V96 cases, including two historic QA cases, unchanged.
alter table public.crm_service_complaints drop constraint if exists crm_service_complaints_category_check;
alter table public.crm_service_complaints add constraint crm_service_complaints_category_check
 check(category in ('service_quality','parts_not_replaced','staff_conduct','vehicle_damage','repeated_service_reminders','other'));

create table if not exists public.crm_service_complaint_statements (
 id uuid primary key default gen_random_uuid(),
 complaint_id uuid not null references public.crm_service_complaints(id) on delete cascade,
 statement_hash text not null check(length(statement_hash)=64),
 customer_statement text not null check(length(btrim(customer_statement)) between 12 and 2000),
 source_interaction_id text,
 created_at timestamptz not null default now(),
 unique(complaint_id,statement_hash)
);
create index if not exists crm_complaint_statements_by_case on public.crm_service_complaint_statements(complaint_id,created_at);
alter table public.crm_service_complaint_statements enable row level security;
revoke all on public.crm_service_complaint_statements from public,anon,authenticated;
grant all on public.crm_service_complaint_statements to service_role;

create index if not exists crm_service_complaints_topic_lookup_idx on public.crm_service_complaints
 (dealership_id,mobile,vehicle_registration_number,category,status,created_at desc);

create or replace function public.frontvox_upsert_service_complaint_v96(
 p_dealership_id uuid,p_created_by uuid,p_customer_name text,p_mobile text,
 p_vehicle_registration text,p_category text,p_customer_statement text,
 p_priority text,p_request_key text,p_source_interaction_id text default null,
 p_requested_at timestamptz default null,p_need_advisor boolean default true
)
returns table(complaint_id uuid, complaint_reference text, callback_id uuid,
 reused_case boolean, statement_added boolean, callback_recorded boolean)
language plpgsql security definer set search_path='' as $$
declare
 c public.crm_service_complaints%rowtype;
 v_vehicle text;
 v_statement_hash text;
 v_added boolean:=false;
 v_rows bigint:=0;
 v_reused boolean:=false;
 v_callback uuid;
begin
 if not exists(select 1 from public.memberships m where m.user_id=p_created_by
  and m.dealership_id=p_dealership_id and m.role in ('super_admin','dealership_manager'))
 then raise exception 'UNAUTHORIZED_FOLLOWUP_ACTOR'; end if;
 v_vehicle=nullif(upper(regexp_replace(coalesce(p_vehicle_registration,''),'[^A-Za-z0-9]','','g')),'');
 if p_customer_name is null or length(btrim(p_customer_name)) not between 2 and 150
 or p_mobile is null or p_mobile !~ '^[+]?[1-9][0-9]{7,14}$'
 or v_vehicle is null or length(v_vehicle) not between 5 and 20
 or p_category not in ('service_quality','parts_not_replaced','staff_conduct','vehicle_damage','repeated_service_reminders','other')
 or length(btrim(coalesce(p_customer_statement,''))) not between 12 and 2000
 or p_priority not in ('low','medium','high')
 or length(coalesce(p_request_key,'')) not between 12 and 128
 or length(coalesce(p_source_interaction_id,'')) > 150
 then raise exception 'INVALID_FOLLOWUP_INPUT'; end if;
 if p_requested_at is not null and p_requested_at <= now()
 then raise exception 'INVALID_FOLLOWUP_TIME'; end if;
 -- A specific category must reflect what the caller actually said.
 if p_category='repeated_service_reminders' and
    p_customer_statement !~* '(बार.?बार|दोबारा|repeated|again|multiple calls|reminder|फ़ोन|फोन|कॉल|call)'
 then raise exception 'REMINDER_COMPLAINT_NEEDS_CALLER_EVIDENCE'; end if;
 -- Serialize same vehicle+category, including differently phrased concurrent requests.
 perform pg_advisory_xact_lock(hashtextextended(p_dealership_id::text||':'||p_mobile||':'||v_vehicle||':'||p_category,0));
 -- Historical cases created before the v96 cutover are left unchanged.
 select * into c from public.crm_service_complaints existing
 where existing.dealership_id=p_dealership_id and existing.mobile=p_mobile
 and existing.vehicle_registration_number=v_vehicle
 and existing.category=p_category and existing.status in ('open','in_review')
 and existing.created_at >= '2026-12-10 18:00:00+05:30'::timestamptz
 order by existing.created_at asc limit 1 for update;
 if found then
    v_reused:=true;
 else
    insert into public.crm_service_complaints
    (dealership_id,request_key,customer_name,mobile,vehicle_registration_number,
     category,details,priority,advisor_followup_requested,created_by)
    values(p_dealership_id,p_request_key,p_customer_name,p_mobile,v_vehicle,p_category,
     left('Customer reported: '||btrim(p_customer_statement),2000),p_priority,
     p_need_advisor,p_created_by)
    returning * into c;
 end if;
 v_statement_hash=encode(sha256(convert_to(lower(regexp_replace(btrim(p_customer_statement),'\s+',' ','g')),'UTF8')),'hex');
 insert into public.crm_service_complaint_statements
 (complaint_id,statement_hash,customer_statement,source_interaction_id)
 values(c.id,v_statement_hash,btrim(p_customer_statement),nullif(p_source_interaction_id,''))
 on conflict(complaint_id,statement_hash) do nothing;
 get diagnostics v_rows=row_count;
 v_added=(v_rows>0);
 -- Do not overwrite an existing case's original alleged facts, status, or priority.
 if p_need_advisor then
    select cb.id into v_callback from public.crm_callbacks cb
    where cb.dealership_id=p_dealership_id and cb.mobile=p_mobile
    and cb.notes like 'Complaint '||c.reference||':%'
    and cb.status in ('pending','scheduled','in_progress')
    order by cb.created_at desc limit 1 for update;
    if v_callback is null then
       insert into public.crm_callbacks
       (dealership_id,customer_name,mobile,requested_at,status,priority,notes,source,created_by,callback_mode)
       values(p_dealership_id,p_customer_name,p_mobile,coalesce(p_requested_at,now()),'pending',
        p_priority,'Complaint '||c.reference||': Human advisor follow-up requested; time not guaranteed. Customer allegation: '||left(p_customer_statement,1700),
        'manual',p_created_by,'human')
       returning id into v_callback;
    end if;
 end if;
 return query select c.id,c.reference,v_callback,v_reused,v_added,v_callback is not null;
end $$;
revoke all on function public.frontvox_upsert_service_complaint_v96(uuid,uuid,text,text,text,text,text,text,text,text,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.frontvox_upsert_service_complaint_v96(uuid,uuid,text,text,text,text,text,text,text,text,timestamptz,boolean) to service_role;
