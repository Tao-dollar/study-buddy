alter table public.profiles
  add column share_streaks boolean not null default false;

comment on column public.profiles.share_streaks is
  'When true, the profile name and current/best reading streaks appear to authenticated users on the leaderboard.';

create index if not exists reading_sessions_completed_leaderboard_idx
  on public.reading_sessions (user_id, completed_at)
  where completed_at is not null;

create or replace function public.get_streak_leaderboard()
returns table (
  display_name text,
  current_streak integer,
  best_streak integer
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with participants as (
    select
      p.id,
      coalesce(nullif(btrim(p.name), ''), 'Study Bud student') as display_name
    from public.profiles p
    where p.share_streaks
      and auth.uid() is not null
  ),
  completed_days as (
    select
      p.id as user_id,
      (s.completed_at at time zone 'UTC')::date as study_day
    from participants p
    join public.reading_sessions s on s.user_id = p.id
    where s.completed_at is not null
      and s.completed_at <= now()
    group by p.id, (s.completed_at at time zone 'UTC')::date
  ),
  numbered_days as (
    select
      user_id,
      study_day,
      row_number() over (partition by user_id order by study_day) as day_number
    from completed_days
  ),
  streak_runs as (
    select
      user_id,
      max(study_day) as last_day,
      count(*)::integer as streak_length
    from numbered_days
    group by user_id, study_day - day_number::integer
  ),
  streak_totals as (
    select
      user_id,
      coalesce(
        max(streak_length) filter (
          where last_day between utc_today - 1 and utc_today
        ),
        0
      )::integer as current_streak,
      coalesce(max(streak_length), 0)::integer as best_streak
    from streak_runs
    cross join (select (now() at time zone 'UTC')::date as utc_today) as today
    group by user_id
  )
  select
    p.display_name,
    coalesce(s.current_streak, 0)::integer as current_streak,
    coalesce(s.best_streak, 0)::integer as best_streak
  from participants p
  join streak_totals s on s.user_id = p.id
  where s.best_streak > 0
  order by s.best_streak desc, s.current_streak desc, p.display_name
  limit 100;
$$;

revoke all on function public.get_streak_leaderboard() from public, anon;
grant execute on function public.get_streak_leaderboard() to authenticated;
