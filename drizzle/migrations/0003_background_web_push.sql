alter table public.push_subscriptions
  add column if not exists time_zone text not null default 'UTC';

create table if not exists public.push_notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  alert_key text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (subscription_id, alert_key)
);

alter table public.push_notification_deliveries enable row level security;
revoke all on public.push_notification_deliveries from anon, authenticated;
grant all on public.push_notification_deliveries to service_role;

create index if not exists push_notification_deliveries_created_at_idx
  on public.push_notification_deliveries(created_at);
