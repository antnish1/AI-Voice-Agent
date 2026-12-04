-- Additive AI callback dispatch metadata. Existing callbacks remain human/manual by default.
alter table public.crm_callbacks
 add column if not exists callback_mode text not null default 'human'
 check (callback_mode in ('ai','human'));
alter table public.crm_callbacks
 add column if not exists ai_dispatch_status text not null default 'none'
 check (ai_dispatch_status in ('none','queued','claimed','submitted','unknown','failed','completed','cancelled'));
alter table public.crm_callbacks
 add column if not exists ai_attempt_id text,
 add column if not exists ai_claimed_at timestamptz,
 add column if not exists ai_submitted_at timestamptz,
 add column if not exists ai_interaction_id text,
 add column if not exists ai_last_outcome text not null default '',
 add column if not exists ai_retry_count integer not null default 0 check(ai_retry_count between 0 and 3),
 add column if not exists ai_last_error text not null default '';
create index if not exists crm_callbacks_ai_due_idx
 on public.crm_callbacks(requested_at,id)
 where callback_mode='ai' and ai_dispatch_status='queued' and status='scheduled';
-- Only already-authorized server code can create and claim outbound callback jobs.
-- Existing CRM RLS remains in force; no new browser write privileges are granted.
