create type public.entry_kind as enum ('class','lab','tutorial','study');
create type public.repeat_kind as enum ('weekly','once');
create type public.reminder_kind as enum ('assignment','test','exam','deadline','custom');
create type public.priority_level as enum ('low','medium','high');
create type public.reminder_repeat as enum ('none','daily','weekly');

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end; $$;

-- Profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text, university text, course_of_study text, level text,
  course_count int default 0,
  preferred_study_times text[] default '{}',
  reminder_time_of_day text,
  onboarded boolean not null default false,
  theme text not null default 'light',
  notify_class_minutes int not null default 30,
  notify_deadline_day boolean not null default true,
  notify_deadline_hour boolean not null default true,
  notify_reading boolean not null default true,
  timetable_start time not null default '06:00',
  timetable_end time not null default '22:00',
  slot_minutes int not null default 60,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "own profile" on public.profiles for all to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name) values (new.id, coalesce(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'full_name'))
  on conflict (id) do nothing;
  return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Courses
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  code text not null, title text, lecturer text,
  color text not null default 'sage',
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.courses to authenticated;
grant all on public.courses to service_role;
alter table public.courses enable row level security;
create policy "own courses" on public.courses for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index on public.courses(user_id);

-- Timetable entries
create table public.timetable_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  course_id uuid references public.courses(id) on delete set null,
  kind public.entry_kind not null default 'class',
  course_code text not null, title text, venue text, lecturer text,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null, end_time time not null,
  color text not null default 'sage',
  repeat public.repeat_kind not null default 'weekly',
  one_off_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time)
);
grant select, insert, update, delete on public.timetable_entries to authenticated;
grant all on public.timetable_entries to service_role;
alter table public.timetable_entries enable row level security;
create policy "own entries" on public.timetable_entries for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index on public.timetable_entries(user_id, day_of_week);
create trigger entries_touch before update on public.timetable_entries for each row execute function public.touch_updated_at();

-- Reminders
create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  kind public.reminder_kind not null default 'custom',
  title text not null, course_code text,
  due_at timestamptz not null,
  priority public.priority_level not null default 'medium',
  repeat public.reminder_repeat not null default 'none',
  snoozed_until timestamptz,
  completed_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.reminders to authenticated;
grant all on public.reminders to service_role;
alter table public.reminders enable row level security;
create policy "own reminders" on public.reminders for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index on public.reminders(user_id, due_at);
create trigger reminders_touch before update on public.reminders for each row execute function public.touch_updated_at();

-- Reading goals
create table public.reading_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  course_code text not null,
  minutes_per_session int not null default 60 check (minutes_per_session > 0),
  sessions_per_week int not null default 3 check (sessions_per_week between 1 and 14),
  preferred_days smallint[] default '{}',
  preferred_time time,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.reading_goals to authenticated;
grant all on public.reading_goals to service_role;
alter table public.reading_goals enable row level security;
create policy "own goals" on public.reading_goals for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Reading sessions
create table public.reading_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  goal_id uuid references public.reading_goals(id) on delete cascade,
  scheduled_at timestamptz not null,
  completed_at timestamptz,
  minutes_done int,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.reading_sessions to authenticated;
grant all on public.reading_sessions to service_role;
alter table public.reading_sessions enable row level security;
create policy "own sessions" on public.reading_sessions for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index on public.reading_sessions(user_id, scheduled_at);

-- Notifications (in-app center)
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  title text not null, body text,
  link text,
  source_type text, source_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
create policy "own notifications" on public.notifications for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index on public.notifications(user_id, created_at desc);

-- Push subscriptions
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  endpoint text not null unique,
  p256dh text not null, auth text not null,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;
alter table public.push_subscriptions enable row level security;
create policy "own push subs" on public.push_subscriptions for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);