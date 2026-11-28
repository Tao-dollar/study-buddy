-- Run once in the Supabase SQL Editor after deploying the function.
-- Replace both placeholder values before running. Store the same random secret
-- in Supabase Edge Function secrets as PUSH_CRON_SECRET.
create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists supabase_vault with schema vault;

select vault.create_secret(
  'https://<project-ref>.supabase.co/functions/v1/send-push-notifications',
  'study_bud_push_function_url'
);

select vault.create_secret(
  '<same value as PUSH_CRON_SECRET>',
  'study_bud_push_cron_secret'
);

select cron.unschedule(jobid)
from cron.job
where jobname = 'study-bud-push-notifications';

select cron.schedule(
  'study-bud-push-notifications',
  '* * * * *',
  $$
    select net.http_post(
      url := (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'study_bud_push_function_url'
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-push-cron-secret', (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'study_bud_push_cron_secret'
        )
      ),
      body := '{}'::jsonb
    );
  $$
);
