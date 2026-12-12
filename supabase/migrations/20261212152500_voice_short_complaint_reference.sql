-- Six-character spoken case IDs for ALL cases; keep immutable legacy CRM references.
-- New reference: C10000..C99999. Older CMP-* values remain unchanged for
-- callback notes, audit trail and existing CRM referential integrity.
-- The public short_reference is unique, durable and never reused (NO CYCLE).
create sequence if not exists public.frontvox_short_complaint_reference_seq
 as bigint increment by 1 minvalue 10000 maxvalue 99999
 start with 10000 no cycle;

alter table public.crm_service_complaints
 add column if not exists short_reference text;

-- Support an existing Cxxxxx reference if a separate deployment wrote one.
do $$
declare v_max_existing bigint;
begin
 select max(n) into v_max_existing from (
   select substring(reference from 2)::bigint as n
   from public.crm_service_complaints where reference ~ '^C[0-9]{5}$'
   union all
   select substring(short_reference from 2)::bigint as n
   from public.crm_service_complaints where short_reference ~ '^C[0-9]{5}$'
 ) existing;
 if v_max_existing is not null then
   if v_max_existing >= 99999 then
     raise exception 'SHORT_COMPLAINT_REFERENCE_RANGE_EXHAUSTED';
   end if;
   perform setval('public.frontvox_short_complaint_reference_seq'::regclass,
     greatest(v_max_existing,
       (select last_value from public.frontvox_short_complaint_reference_seq)), true);
 end if;
end $$;

-- For new complaints the stored canonical reference itself is short.
alter table public.crm_service_complaints
 alter column reference set default
 ('C' || nextval('public.frontvox_short_complaint_reference_seq'::regclass)::text);

-- Existing CMP-* complaints get a safe public alias without rewriting reference.
update public.crm_service_complaints
 set short_reference=case when reference ~ '^C[0-9]{5}$' then reference
   else 'C' || nextval('public.frontvox_short_complaint_reference_seq'::regclass)::text end
 where short_reference is null;

-- Both aliases and canonical short IDs occupy the same namespace.
create unique index if not exists crm_service_complaints_short_reference_key
 on public.crm_service_complaints (short_reference);
alter table public.crm_service_complaints
 alter column short_reference set not null;

do $$ begin
 if not exists(select 1 from pg_constraint where conname='crm_service_complaints_short_reference_format_check'
  and conrelid='public.crm_service_complaints'::regclass) then
   alter table public.crm_service_complaints
    add constraint crm_service_complaints_short_reference_format_check
    check(short_reference ~ '^C[0-9]{5}$');
 end if;
end $$;

-- RPC inserts already omit reference: the original ref gets the default Cxxxxx.
-- Preserve it as the short alias on every NEW row. Explicit old-style inserts
-- get their own short alias from the same non-cycling sequence.
create or replace function public.frontvox_assign_short_complaint_reference()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.short_reference is null then
   new.short_reference:=case when new.reference ~ '^C[0-9]{5}$'
     then new.reference
     else 'C' || nextval('public.frontvox_short_complaint_reference_seq'::regclass)::text end;
 end if;
 return new;
end $$;

drop trigger if exists frontvox_assign_short_complaint_reference
 on public.crm_service_complaints;
create trigger frontvox_assign_short_complaint_reference
 before insert on public.crm_service_complaints
 for each row execute function public.frontvox_assign_short_complaint_reference();

alter sequence public.frontvox_short_complaint_reference_seq
 owned by public.crm_service_complaints.reference;
revoke all on sequence public.frontvox_short_complaint_reference_seq from public,anon,authenticated;
grant usage on sequence public.frontvox_short_complaint_reference_seq to service_role;
revoke all on function public.frontvox_assign_short_complaint_reference()
 from public,anon,authenticated;

comment on column public.crm_service_complaints.short_reference is
 'Six-character customer-facing case number for both historical and new complaints. Legacy reference remains immutable.';
