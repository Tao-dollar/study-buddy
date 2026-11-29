alter table public.profiles
  add column if not exists text_size text not null default 'medium',
  add column if not exists reduce_motion boolean not null default false;

update public.profiles
set theme = 'light'
where theme not in ('system', 'light', 'dark', 'sepia', 'high-contrast');

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_theme_allowed_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_theme_allowed_check
      check (theme in ('system', 'light', 'dark', 'sepia', 'high-contrast'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_text_size_allowed_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_text_size_allowed_check
      check (text_size in ('small', 'medium', 'large'));
  end if;
end;
$$;
