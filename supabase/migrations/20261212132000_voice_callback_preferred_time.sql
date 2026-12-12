-- Kajal v107: an operational created/requested timestamp is NOT the
-- customer's approved callback time. Nullable by design; NO auto-dial changes.
alter table public.crm_callbacks
 add column if not exists preferred_callback_at timestamptz;

-- Only backfill requests for which the original record independently
-- establishes an explicit preference. Unscheduled complaint callbacks stay NULL.
update public.crm_callbacks
 set preferred_callback_at=requested_at
 where preferred_callback_at is null and
 (
  (source='verified_call_result' and notes like 'Customer-requested follow-up.%')
  or (source='manual' and notes like 'Voice advisor request [%Customer preferred callback date/time requested.%')
  or (source='manual' and notes not like 'Voice advisor request [%'
      and notes not like 'Complaint %')
 );

comment on column public.crm_callbacks.preferred_callback_at is
 'Customer-selected callback time, not proof of staff/AI dial acceptance; NULL means time to be agreed.';
