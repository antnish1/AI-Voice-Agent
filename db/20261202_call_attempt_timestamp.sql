alter table public.voice_call_records add column if not exists attempted_at timestamptz;
