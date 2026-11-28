# Study Bud

Study Bud is a student study planner built with TanStack Start, React, Tailwind
CSS, and Supabase. It includes a weekly timetable, reminders, a reading planner,
notifications, and account settings.

## Local development

1. Create a Supabase project and apply the SQL migrations in order in its SQL
   Editor:
   [`0000_migration.sql`](./drizzle/migrations/0000_migration.sql), then
   [`0001_reading_session_timer.sql`](./drizzle/migrations/0001_reading_session_timer.sql),
   [`0002_add_church_unit_to_profile.sql`](./drizzle/migrations/0002_add_church_unit_to_profile.sql),
   then [`0003_background_web_push.sql`](./drizzle/migrations/0003_background_web_push.sql).
   These migrations add persistent reading clock-in/clock-out tracking, an
   optional church-unit profile field, and storage for background push
   subscriptions and delivery deduplication. If using the Supabase CLI, update
   `project_id` in `supabase/config.toml` to the new project's reference.
2. Copy `.env.example` to `.env.local` and set:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `VITE_VAPID_PUBLIC_KEY` (required for background push notifications)
3. Configure Google as an OAuth provider in Supabase Auth. In Google Cloud,
   authorize the callback URL shown by Supabase. In Supabase URL Configuration,
   allow `http://localhost:5173/**` and your deployed app URLs.
4. Install dependencies and start the dev server:

   ```sh
   bun install
   bun run dev
   ```

`.env.local` is ignored by Git. Never put the service-role key in a `VITE_*`
variable or commit it.

## Deploy to Vercel

1. Push the project to a Git provider and import it into Vercel.
2. Set `NITRO_PRESET=vercel` in the Vercel project environment. Use `bun run
build` as the build command; the Vercel preset outputs `.vercel/output`.
3. Configure these Vercel environment variables for Production and Preview:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
4. Add the production domain and any Vercel preview URLs to Supabase Auth's
   allowed redirect URLs. Set the Supabase Site URL to the production domain.
5. Redeploy after setting environment variables, then verify Google sign-in,
   onboarding, private data access, account deletion, and the production build.

The service-role key is server-only and must never be exposed to the browser.
`VITE_SUPABASE_PROJECT_ID` and `LOVABLE_DB_MIGRATION_URL` in `.env.example` are
optional; the latter is only needed for Drizzle CLI migrations instead of
applying the SQL in Supabase.

## Background push notifications

Background alerts use the browser's Web Push API and a scheduled Supabase Edge
Function. Users must opt in on the Notifications page. The function honors the
existing class, deadline, and reading notification settings and runs once per
minute. It requires a secure site (HTTPS; localhost is secure, but this
project disables its service worker in the development server). On iOS/iPadOS,
the site must be installed to the Home Screen and the OS/browser must support
Web Push.

1. Generate a VAPID key pair with `npx web-push generate-vapid-keys`. Add the
   public key as `VITE_VAPID_PUBLIC_KEY` in `.env.local` and in Vercel's
   Production/Preview environment variables. Keep the private key out of the
   browser bundle and source control.
2. Set the Edge Function secrets in the linked Supabase project:

   ```sh
   supabase secrets set VAPID_PUBLIC_KEY="YOUR_VAPID_PUBLIC_KEY" \
     VAPID_PRIVATE_KEY="YOUR_VAPID_PRIVATE_KEY" \
     VAPID_SUBJECT="mailto:your-email@example.com" \
     PUSH_CRON_SECRET="YOUR_LONG_RANDOM_CRON_SECRET"
   ```

   The same public key must be used for `VITE_VAPID_PUBLIC_KEY` and
   `VAPID_PUBLIC_KEY`. Never add the private key or cron secret to a `VITE_*`
   variable or commit them.

3. Deploy the sender:

   ```sh
   supabase functions deploy send-push-notifications
   ```

4. Open [`supabase/schedule_push_notifications.sql`](./supabase/schedule_push_notifications.sql),
   replace the project-ref and cron-secret placeholders, then run it once in
   the Supabase SQL Editor. It enables `pg_cron`/`pg_net`, stores the function
   URL and cron secret in Supabase Vault, and schedules the sender every minute.
5. Redeploy the website after setting `VITE_VAPID_PUBLIC_KEY`, then open
   Notifications and choose **Turn on**. The browser asks for permission and
   saves a push subscription for that device. **Turn off** removes it.

## Validation

```sh
bun run test
bun run build
```
