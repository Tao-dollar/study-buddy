alter table public.reading_sessions
  add column if not exists started_at timestamptz;

create unique index if not exists reading_sessions_one_active_per_user
  on public.reading_sessions(user_id)
  where started_at is not null and completed_at is null;
