-- Allow Frontier Kia voice bookings without collecting vehicle registration.
-- Preserves dealership authorization, customer consent and duplicate request protection.
-- Frontier KIA: dealership-authorized service booking acceptance with unlimited
-- capacity. This confirms the CUSTOMER'S SERVICE BOOKING; no driver is assigned.
-- Do not change the MG booking RPCs, role mappings, or capacity inventory.
create or replace function public.frontvox_confirm_kia_service_booking(
 p_dealership_id uuid,p_created_by uuid,p_customer_name text,p_mobile text,
 p_vehicle_registration text,p_slot_at timestamptz,p_kind text,
 p_pickup_address text,p_drop_address text,p_notes text,p_request_key text
) returns table(
 appointment_id uuid,booking_reference text,appointment_status text,
 appointment_at timestamptz,duplicate_request boolean
)
language plpgsql security definer set search_path=''
as $function$
declare
 v_old public.crm_appointments%rowtype;
 v_inserted public.crm_appointments%rowtype;
 v_customer_id uuid;
 v_reg text;
 v_mobile_local text;
 v_mobile_digits text;
 v_ref text;
begin
 -- This function is executable by service_role only (see grants below).
 if not exists(select 1 from public.dealerships d
     where d.id=p_dealership_id and d.name='Frontier Kia' and d.is_active)
 or not exists(select 1 from public.memberships m
     where m.dealership_id=p_dealership_id and m.user_id=p_created_by
       and m.role='management')
 then raise exception 'KIA_BOOKING_ACTOR_NOT_VERIFIED'; end if;
 v_reg:=upper(regexp_replace(coalesce(p_vehicle_registration,''),'[^A-Za-z0-9]','','g'));
 if p_customer_name is null or length(trim(p_customer_name)) not between 2 and 150
    or p_mobile !~ '^\+91[6-9][0-9]{9}$'
    or p_slot_at is null or p_slot_at<=now()
    or p_kind not in ('service','pickup')
    or p_request_key is null or length(p_request_key) not between 12 and 128
    or length(coalesce(p_notes,''))>1800
 then raise exception 'INVALID_KIA_BOOKING_INPUT'; end if;
 -- Pickup address may be partial or omitted; human service staff verifies details.
 if length(coalesce(p_pickup_address,''))>500 or length(coalesce(p_drop_address,''))>500
 then raise exception 'INVALID_KIA_BOOKING_INPUT'; end if;
 if v_reg !~ '^[A-Z0-9]{5,20}$' then v_reg:=null; end if;
 v_mobile_local:=right(p_mobile,10);
 v_mobile_digits:=substring(p_mobile from 2);
 -- No new-customer prerequisite. Still honor all explicit DNC/opt-out flags.
 if exists(select 1 from public.crm_contact_suppressions s
   where s.dealership_id=p_dealership_id
    and s.mobile in (p_mobile,v_mobile_digits,v_mobile_local))
 or exists(select 1 from public.customers c where c.dealership_id=p_dealership_id
    and c.mobile in (p_mobile,v_mobile_digits,v_mobile_local)
    and (c.do_not_call or lower(coalesce(c.consent_status,'')) in
      ('declined','denied','revoked','withdrawn','opted_out','no','false','rejected')))
 then raise exception 'CUSTOMER_DO_NOT_CALL'; end if;
 select c.id into v_customer_id from public.customers c
 where c.dealership_id=p_dealership_id
  and c.mobile in (p_mobile,v_mobile_digits,v_mobile_local)
  and lower(trim(c.name))=lower(trim(p_customer_name))
 order by c.id limit 1;
 -- Concurrent retries for the same vehicle/household cannot double-book.
 perform pg_advisory_xact_lock(hashtextextended(p_dealership_id::text||':'||p_mobile,0));
 select * into v_old from public.crm_appointments a
 where a.dealership_id=p_dealership_id and a.booking_request_key=p_request_key
 limit 1 for update;
 if found and v_old.status='confirmed' and v_old.booking_reference is not null then
  return query select v_old.id,v_old.booking_reference,v_old.status,v_old.appointment_at,true;
  return;
 end if;
 -- An existing confirmed booking for this vehicle is authoritative:
 -- never create a second one or falsely promise a different date.
 select * into v_old from public.crm_appointments a
 where a.dealership_id=p_dealership_id and ((v_reg is not null and a.vehicle_registration_number=v_reg) or
      (a.mobile=p_mobile and a.appointment_at=p_slot_at))
 and a.status='confirmed' and a.appointment_at>=now()-interval '12 hours'
 order by a.appointment_at limit 1 for update;
 if found then
  return query select v_old.id,v_old.booking_reference,v_old.status,v_old.appointment_at,true;
  return;
 end if;
 -- Upgrade a previous unconfirmed KIA request for this vehicle, rather than
 -- creating duplicate rows when the customer repeats/revises their preference.
 select * into v_old from public.crm_appointments a
 where a.dealership_id=p_dealership_id and ((v_reg is not null and a.vehicle_registration_number=v_reg) or
      (a.mobile=p_mobile and a.appointment_at=p_slot_at))
 and a.status in ('requested','pending') and a.appointment_at>=now()-interval '12 hours'
 order by a.created_at desc limit 1 for update;
 v_ref:=nextval('public.crm_booking_reference_five_digit_seq'::regclass)::text;
 if found then
  update public.crm_appointments a set
   customer_id=coalesce(v_customer_id,a.customer_id),customer_name=trim(p_customer_name),
   mobile=p_mobile,appointment_at=p_slot_at,
   purpose=case when p_kind='pickup' then 'Service with pickup and drop' else 'Service visit' end,
   status='confirmed',workshop_confirmed=true,booking_reference=v_ref,
   booking_request_key=p_request_key,booking_slot_id=null,booking_source='voice_agent',
   pickup_address=nullif(trim(coalesce(p_pickup_address,'')),''),
   drop_address=nullif(trim(coalesce(p_drop_address,'')),''),
   vehicle_registration_number=coalesce(v_reg,a.vehicle_registration_number),notes=coalesce(p_notes,'')
  where a.id=v_old.id
  returning * into v_inserted;
 else
  insert into public.crm_appointments(
   dealership_id,created_by,customer_id,customer_name,mobile,appointment_at,
   purpose,status,workshop_confirmed,notes,booking_slot_id,booking_reference,
   booking_request_key,booking_source,pickup_address,drop_address,vehicle_registration_number
  ) values(
   p_dealership_id,p_created_by,v_customer_id,trim(p_customer_name),p_mobile,p_slot_at,
   case when p_kind='pickup' then 'Service with pickup and drop' else 'Service visit' end,
   'confirmed',true,coalesce(p_notes,''),null,v_ref,p_request_key,'voice_agent',
   nullif(trim(coalesce(p_pickup_address,'')),''),
   nullif(trim(coalesce(p_drop_address,'')),''),
   v_reg
  ) returning * into v_inserted;
 end if;
 -- Record a separately actionable pickup task; no driver is assigned or
 -- pickup window guaranteed by accepting a service booking.
 if p_kind='pickup' then
  insert into public.crm_pickup_drop(
   dealership_id,customer_id,customer_name,mobile,pickup_address,drop_address,
   requested_at,status,workshop_confirmed,notes,created_by
  ) values(
   p_dealership_id,v_customer_id,trim(p_customer_name),p_mobile,
   coalesce(nullif(trim(coalesce(p_pickup_address,'')),''),'Address to be confirmed by service team'),
   coalesce(nullif(trim(coalesce(p_drop_address,'')),''),'Address to be confirmed by service team'),p_slot_at,
   'requested',false,'Service booking '||v_ref||' — driver allocation pending. Service team must instruct assigned driver to call customer 1 hour before leaving for pickup; this call is not automatically dispatched.',p_created_by
  );
 end if;
 return query select v_inserted.id,v_inserted.booking_reference,
                     v_inserted.status,v_inserted.appointment_at,false;
end $function$;
revoke all on function public.frontvox_confirm_kia_service_booking(uuid,uuid,text,text,text,timestamptz,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.frontvox_confirm_kia_service_booking(uuid,uuid,text,text,text,timestamptz,text,text,text,text,text) to service_role;
 then v_reg:=null; end if;
 v_mobile_local:=right(p_mobile,10);
 v_mobile_digits:=substring(p_mobile from 2);
 -- No new-customer prerequisite. Still honor all explicit DNC/opt-out flags.
 if exists(select 1 from public.crm_contact_suppressions s
   where s.dealership_id=p_dealership_id
    and s.mobile in (p_mobile,v_mobile_digits,v_mobile_local))
 or exists(select 1 from public.customers c where c.dealership_id=p_dealership_id
    and c.mobile in (p_mobile,v_mobile_digits,v_mobile_local)
    and (c.do_not_call or lower(coalesce(c.consent_status,'')) in
      ('declined','denied','revoked','withdrawn','opted_out','no','false','rejected')))
 then raise exception 'CUSTOMER_DO_NOT_CALL'; end if;
 select c.id into v_customer_id from public.customers c
 where c.dealership_id=p_dealership_id
  and c.mobile in (p_mobile,v_mobile_digits,v_mobile_local)
  and lower(trim(c.name))=lower(trim(p_customer_name))
 order by c.id limit 1;
 -- Concurrent retries for the same vehicle/household cannot double-book.
 perform pg_advisory_xact_lock(hashtextextended(p_dealership_id::text||':'||v_reg,0));
 select * into v_old from public.crm_appointments a
 where a.dealership_id=p_dealership_id and a.booking_request_key=p_request_key
 limit 1 for update;
 if found and v_old.status='confirmed' and v_old.booking_reference is not null then
  return query select v_old.id,v_old.booking_reference,v_old.status,v_old.appointment_at,true;
  return;
 end if;
 -- An existing confirmed booking for this vehicle is authoritative:
 -- never create a second one or falsely promise a different date.
 select * into v_old from public.crm_appointments a
 where a.dealership_id=p_dealership_id and a.vehicle_registration_number=v_reg
 and a.status='confirmed' and a.appointment_at>=now()-interval '12 hours'
 order by a.appointment_at limit 1 for update;
 if found then
  return query select v_old.id,v_old.booking_reference,v_old.status,v_old.appointment_at,true;
  return;
 end if;
 -- Upgrade a previous unconfirmed KIA request for this vehicle, rather than
 -- creating duplicate rows when the customer repeats/revises their preference.
 select * into v_old from public.crm_appointments a
 where a.dealership_id=p_dealership_id and a.vehicle_registration_number=v_reg
 and a.status in ('requested','pending') and a.appointment_at>=now()-interval '12 hours'
 order by a.created_at desc limit 1 for update;
 v_ref:=nextval('public.crm_booking_reference_five_digit_seq'::regclass)::text;
 if found then
  update public.crm_appointments a set
   customer_id=coalesce(v_customer_id,a.customer_id),customer_name=trim(p_customer_name),
   mobile=p_mobile,appointment_at=p_slot_at,
   purpose=case when p_kind='pickup' then 'Service with pickup and drop' else 'Service visit' end,
   status='confirmed',workshop_confirmed=true,booking_reference=v_ref,
   booking_request_key=p_request_key,booking_slot_id=null,booking_source='voice_agent',
   pickup_address=nullif(trim(coalesce(p_pickup_address,'')),''),
   drop_address=nullif(trim(coalesce(p_drop_address,'')),''),
   vehicle_registration_number=v_reg,notes=coalesce(p_notes,'')
  where a.id=v_old.id
  returning * into v_inserted;
 else
  insert into public.crm_appointments(
   dealership_id,created_by,customer_id,customer_name,mobile,appointment_at,
   purpose,status,workshop_confirmed,notes,booking_slot_id,booking_reference,
   booking_request_key,booking_source,pickup_address,drop_address,vehicle_registration_number
  ) values(
   p_dealership_id,p_created_by,v_customer_id,trim(p_customer_name),p_mobile,p_slot_at,
   case when p_kind='pickup' then 'Service with pickup and drop' else 'Service visit' end,
   'confirmed',true,coalesce(p_notes,''),null,v_ref,p_request_key,'voice_agent',
   nullif(trim(coalesce(p_pickup_address,'')),''),
   nullif(trim(coalesce(p_drop_address,'')),''),
   v_reg
  ) returning * into v_inserted;
 end if;
 -- Record a separately actionable pickup task; no driver is assigned or
 -- pickup window guaranteed by accepting a service booking.
 if p_kind='pickup' then
  insert into public.crm_pickup_drop(
   dealership_id,customer_id,customer_name,mobile,pickup_address,drop_address,
   requested_at,status,workshop_confirmed,notes,created_by
  ) values(
   p_dealership_id,v_customer_id,trim(p_customer_name),p_mobile,
   trim(p_pickup_address),trim(p_drop_address),p_slot_at,
   'requested',false,'Service booking '||v_ref||' — driver allocation pending. Service team must instruct assigned driver to call customer 1 hour before leaving for pickup; this call is not automatically dispatched.',p_created_by
  );
 end if;
 return query select v_inserted.id,v_inserted.booking_reference,
                     v_inserted.status,v_inserted.appointment_at,false;
end $function$;
revoke all on function public.frontvox_confirm_kia_service_booking(uuid,uuid,text,text,text,timestamptz,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.frontvox_confirm_kia_service_booking(uuid,uuid,text,text,text,timestamptz,text,text,text,text,text) to service_role;
