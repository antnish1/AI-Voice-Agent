-- Reviewed fix for the schedule editor / Supabase RPC mismatch on 2026-12-12.
-- Extends only retry limits; preserves original IT Super User authorization,
-- approved statuses, 30-day window, date checks, calling hours and launch lock.
-- Supports 0-3 retries and 5/30/60/120 minute intervals.
-- Deployment requires separately approved production database migration.
CREATE OR REPLACE FUNCTION private_review_schedule.save_schedule(p_campaign uuid, p_dealership uuid, p_schedule jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_status text;v_start date;v_end date;v_from time;v_to time;v_days jsonb;v_interval integer;v_retries integer;
BEGIN
 IF auth.uid() IS DISTINCT FROM '5bd78ada-44f5-4045-a9fb-75c9dad69893'::uuid
 OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=auth.uid() AND lower(email)='it@insureit.in'
    AND coalesce(raw_app_meta_data->>'frontvox_account_state','active')='active'
    AND (banned_until IS NULL OR banned_until<=now()))
 OR NOT EXISTS(SELECT 1 FROM public.memberships WHERE user_id=auth.uid() AND role='super_admin')
 THEN RAISE EXCEPTION 'Not authorized';END IF;
 IF jsonb_typeof(p_schedule) IS DISTINCT FROM 'object'
 OR coalesce(p_schedule->>'start','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 OR coalesce(p_schedule->>'end','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 OR coalesce(p_schedule->>'from','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
 OR coalesce(p_schedule->>'to','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
 THEN RAISE EXCEPTION 'Invalid schedule';END IF;
 v_start:=(p_schedule->>'start')::date;v_end:=(p_schedule->>'end')::date;
 v_from:=(p_schedule->>'from')::time;v_to:=(p_schedule->>'to')::time;
 v_days:=p_schedule->'days';
 v_interval:=(p_schedule->>'retry_interval_minutes')::integer;
 v_retries:=(p_schedule->>'max_retries')::integer;
 IF v_end<v_start OR (v_end+v_to)-(v_start+v_from)>interval '30 days'
 OR v_from>=v_to OR coalesce(p_schedule->>'start_mode','custom') NOT IN ('now','custom')
 OR (coalesce(p_schedule->>'start_mode','custom')='custom'
   AND (v_start+v_from) AT TIME ZONE 'Asia/Kolkata'<now())
 OR (coalesce(p_schedule->>'start_mode','custom')='now'
   AND (v_start<>(now() AT TIME ZONE 'Asia/Kolkata')::date
   OR (v_end+v_to) AT TIME ZONE 'Asia/Kolkata'<=now()+interval '2 minutes'))
 OR v_interval IS NULL OR v_interval NOT IN (5,30,60,120)
 OR v_retries IS NULL OR v_retries NOT BETWEEN 0 AND 3
 OR p_schedule->>'cps' IS DISTINCT FROM '1'
 THEN RAISE EXCEPTION 'Invalid schedule limits';END IF;
 IF jsonb_typeof(v_days) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid days';END IF;
 IF jsonb_array_length(v_days) NOT BETWEEN 1 AND 7 OR EXISTS(
   SELECT 1 FROM jsonb_array_elements_text(v_days) d
   WHERE d NOT IN ('Mon','Tue','Wed','Thu','Fri','Sat','Sun') OR d IS NULL
 ) OR (SELECT count(DISTINCT d) FROM jsonb_array_elements_text(v_days) d)<>jsonb_array_length(v_days)
 THEN RAISE EXCEPTION 'Invalid days';END IF;
 SELECT status INTO v_status FROM public.campaigns WHERE id=p_campaign AND dealership_id=p_dealership FOR UPDATE;
 IF (v_status IS NULL OR v_status NOT IN ('DRAFT','PENDING','PENDING_MANAGER_APPROVAL','PAUSED','APPROVED'))
 OR EXISTS(SELECT 1 FROM public.voice_campaign_launches WHERE campaign_id=p_campaign)
 THEN RAISE EXCEPTION 'Schedule is locked';END IF;
 UPDATE public.campaign_draft_configs SET configuration=jsonb_set(configuration,'{schedule}',jsonb_build_object(
  'start_mode',coalesce(p_schedule->>'start_mode','custom'),'start',v_start::text,'end',v_end::text,
  'days',v_days,'from',p_schedule->>'from','to',p_schedule->>'to','cps',1,
  'max_retries',v_retries,'retry_interval_minutes',v_interval))
 WHERE campaign_id=p_campaign AND dealership_id=p_dealership;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing campaign configuration';END IF;
END $function$
;
