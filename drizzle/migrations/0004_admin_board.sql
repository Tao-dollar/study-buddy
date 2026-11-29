create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated;
grant all on public.admin_users to service_role;

create table public.daily_tips (
  id uuid primary key default gen_random_uuid(),
  day_of_week smallint not null unique check (day_of_week between 0 and 6),
  content text not null check (length(btrim(content)) between 1 and 500),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.daily_tips enable row level security;
grant select on public.daily_tips to anon, authenticated;
grant all on public.daily_tips to service_role;
create policy "public can read active daily tips" on public.daily_tips
  for select to anon, authenticated using (is_active);
create trigger daily_tips_touch before update on public.daily_tips
  for each row execute function public.touch_updated_at();

insert into public.daily_tips (day_of_week, content) values
  (0, 'Sundays are for soft starts — glance at the week ahead, then rest.'),
  (1, 'New week, fresh page. Pick just one thing to finish today.'),
  (2, 'Twenty focused minutes beat two distracted hours. Set a little timer.'),
  (3, 'Midweek check-in: drink some water and stretch your shoulders.'),
  (4, 'Future-you says thanks for every small task you clear today.'),
  (5, 'Nearly the weekend — tidy your notes so Monday feels lighter.'),
  (6, 'Rest is part of the plan. A short walk counts as studying, promise.')
on conflict (day_of_week) do nothing;

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 120),
  body text not null check (length(btrim(body)) between 1 and 2000),
  is_active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
alter table public.announcements enable row level security;
grant select on public.announcements to anon, authenticated;
grant all on public.announcements to service_role;
create policy "public can read current announcements" on public.announcements
  for select to anon, authenticated
  using (
    is_active
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at > now())
  );
create trigger announcements_touch before update on public.announcements
  for each row execute function public.touch_updated_at();

create table public.app_settings (
  id boolean primary key default true check (id),
  maintenance_mode boolean not null default false,
  maintenance_message text not null default 'Study Bud is taking a short break for maintenance. Please check back soon.',
  default_notify_class_minutes int not null default 30
    check (default_notify_class_minutes between 1 and 120),
  default_notify_deadline_day boolean not null default true,
  default_notify_deadline_hour boolean not null default true,
  default_notify_reading boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
grant select on public.app_settings to anon, authenticated;
grant all on public.app_settings to service_role;
create policy "public can read app settings" on public.app_settings
  for select to anon, authenticated using (true);
create trigger app_settings_touch before update on public.app_settings
  for each row execute function public.touch_updated_at();
insert into public.app_settings (id) values (true) on conflict (id) do nothing;

create table public.user_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('bug', 'feedback', 'account', 'other')),
  title text not null check (length(btrim(title)) between 1 and 120),
  details text not null check (length(btrim(details)) between 1 and 3000),
  status text not null default 'new'
    check (status in ('new', 'in_progress', 'resolved')),
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.user_reports enable row level security;
revoke all on public.user_reports from anon, authenticated;
grant select (id, user_id, category, title, details, status, created_at, updated_at)
  on public.user_reports to authenticated;
grant insert (user_id, category, title, details) on public.user_reports to authenticated;
grant all on public.user_reports to service_role;
create policy "users can read their own reports" on public.user_reports
  for select to authenticated using (auth.uid() = user_id);
create policy "users can submit their own reports" on public.user_reports
  for insert to authenticated with check (auth.uid() = user_id);
create trigger user_reports_touch before update on public.user_reports
  for each row execute function public.touch_updated_at();

drop policy if exists "own sessions" on public.reading_sessions;
create policy "users can read their own reading sessions" on public.reading_sessions
  for select to authenticated using (auth.uid() = user_id);
create policy "users can schedule their own reading sessions" on public.reading_sessions
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and (
      goal_id is null
      or exists (
        select 1 from public.reading_goals
        where reading_goals.id = reading_sessions.goal_id
          and reading_goals.user_id = auth.uid()
      )
    )
  );
create policy "users can delete unclocked reading sessions" on public.reading_sessions
  for delete to authenticated using (auth.uid() = user_id and started_at is null);
revoke insert, update, delete on public.reading_sessions from authenticated;
grant insert (goal_id, scheduled_at, user_id) on public.reading_sessions to authenticated;
grant delete on public.reading_sessions to authenticated;
grant all on public.reading_sessions to service_role;

alter table public.reading_sessions
  drop constraint if exists reading_sessions_goal_id_fkey;
alter table public.reading_sessions
  add constraint reading_sessions_goal_id_fkey
  foreign key (goal_id) references public.reading_goals(id) on delete set null;

create or replace function public.clock_in_reading_session(p_goal_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_session_id uuid;
  v_started_at timestamptz := now();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.reading_goals
    where id = p_goal_id and user_id = v_user_id and active
  ) then
    raise exception 'Active reading goal not found' using errcode = '22023';
  end if;

  select id into v_session_id
  from public.reading_sessions
  where user_id = v_user_id
    and goal_id = p_goal_id
    and started_at is null
    and completed_at is null
  order by scheduled_at
  limit 1
  for update;

  if v_session_id is null then
    insert into public.reading_sessions (user_id, goal_id, scheduled_at, started_at)
    values (v_user_id, p_goal_id, v_started_at, v_started_at)
    returning id into v_session_id;
  else
    update public.reading_sessions
    set scheduled_at = v_started_at, started_at = v_started_at
    where id = v_session_id and user_id = v_user_id;
  end if;

  return v_session_id;
end;
$$;
revoke all on function public.clock_in_reading_session(uuid) from public, anon;
grant execute on function public.clock_in_reading_session(uuid) to authenticated;

create or replace function public.clock_out_reading_session(p_session_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_started_at timestamptz;
  v_completed_at timestamptz := now();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select started_at into v_started_at
  from public.reading_sessions
  where id = p_session_id and user_id = v_user_id and completed_at is null
  for update;

  if not found or v_started_at is null then
    raise exception 'Active reading session not found' using errcode = '22023';
  end if;

  update public.reading_sessions
  set completed_at = v_completed_at,
      minutes_done = greatest(1, floor(extract(epoch from (v_completed_at - v_started_at)) / 60)::int)
  where id = p_session_id and user_id = v_user_id;

  return p_session_id;
end;
$$;
revoke all on function public.clock_out_reading_session(uuid) from public, anon;
grant execute on function public.clock_out_reading_session(uuid) to authenticated;

create or replace function public.complete_reading_session(p_session_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_started_at timestamptz;
  v_completed_at timestamptz;
  v_minutes int;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select s.started_at, s.completed_at, g.minutes_per_session
  into v_started_at, v_completed_at, v_minutes
  from public.reading_sessions s
  left join public.reading_goals g on g.id = s.goal_id and g.user_id = v_user_id
  where s.id = p_session_id and s.user_id = v_user_id
  for update of s;

  if not found or v_started_at is not null or v_completed_at is not null then
    raise exception 'Scheduled reading session not found' using errcode = '22023';
  end if;

  update public.reading_sessions
  set completed_at = now(), minutes_done = v_minutes
  where id = p_session_id and user_id = v_user_id;

  return p_session_id;
end;
$$;
revoke all on function public.complete_reading_session(uuid) from public, anon;
grant execute on function public.complete_reading_session(uuid) to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings public.app_settings%rowtype;
begin
  select * into v_settings from public.app_settings where id = true;
  insert into public.profiles (
    id, name, notify_class_minutes, notify_deadline_day, notify_deadline_hour, notify_reading
  )
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'full_name'),
    coalesce(v_settings.default_notify_class_minutes, 30),
    coalesce(v_settings.default_notify_deadline_day, true),
    coalesce(v_settings.default_notify_deadline_hour, true),
    coalesce(v_settings.default_notify_reading, true)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
