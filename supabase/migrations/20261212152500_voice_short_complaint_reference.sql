-- New voice CRM complaint IDs: C10000..C99999 (six spoken characters).
-- Preserve every historical CMP-... reference. Do not renumber old cases:
-- other callback notes, audits and customer communications use the original IDs.
-- The existing unique constraint on crm_service_complaints.reference protects
-- globally unique case references; no cycling and no silent reuse on exhaustion.
create sequence if not exists public.frontvox_short_complaint_reference_seq
 as bigint increment by 1 minvalue 10000 maxvalue 99999
 start with 10000 no cycle;

-- Ensure the new sequence cannot collide with pre-existing Cxxxxx references.
-- No Cxxxxx rows existed at design time, but preserve them if another environment
-- already has some. This migration only updates the default for FUTURE rows.
do $$
declare
 v_max_existing bigint;
begin
 select max(substring(reference from 2)::bigint) into v_max_existing
 from public.crm_service_complaints
 where reference ~ '^C[0-9]{5}$'
   and substring(reference from 2)::bigint >= 10000;
 if v_max_existing is not null then
   if v_max_existing >= 99999 then
     raise exception 'SHORT_COMPLAINT_REFERENCE_RANGE_EXHAUSTED';
   end if;
   perform setval('public.frontvox_short_complaint_reference_seq'::regclass,
     greatest(v_max_existing,
       (select last_value from public.frontvox_short_complaint_reference_seq)),true);
 end if;
end $$;

alter table public.crm_service_complaints
 alter column reference set default
 ('C' || nextval('public.frontvox_short_complaint_reference_seq'::regclass)::text);

alter sequence public.frontvox_short_complaint_reference_seq
 owned by public.crm_service_complaints.reference;
revoke all on sequence public.frontvox_short_complaint_reference_seq from public,anon,authenticated;
grant usage on sequence public.frontvox_short_complaint_reference_seq to service_role;

comment on column public.crm_service_complaints.reference is
 'Future cases use C plus five digits (C10000..C99999). Historical CMP-* case references remain immutable.';
