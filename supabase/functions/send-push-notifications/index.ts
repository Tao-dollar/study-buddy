import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

import { collectStudyAlerts } from "../_shared/study-notifications.ts";

type PushSubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  time_zone: string;
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function secretMatches(provided: string, expected: string): boolean {
  const encoder = new TextEncoder();
  const providedBytes = encoder.encode(provided);
  const expectedBytes = encoder.encode(expected);
  if (providedBytes.length !== expectedBytes.length) return false;
  let difference = 0;
  for (let index = 0; index < providedBytes.length; index += 1) {
    difference |= providedBytes[index]! ^ expectedBytes[index]!;
  }
  return difference === 0;
}

function pushStatusCode(error: unknown): number | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    typeof error.statusCode === "number"
  ) {
    return error.statusCode;
  }
  return undefined;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const cronSecret = Deno.env.get("PUSH_CRON_SECRET");
  if (!cronSecret) {
    console.error("PUSH_CRON_SECRET is not configured.");
    return jsonResponse({ error: "Push sender is not configured." }, 500);
  }
  if (!secretMatches(request.headers.get("x-push-cron-secret") ?? "", cronSecret)) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const vapidSubject = Deno.env.get("VAPID_SUBJECT");
  if (!supabaseUrl || !serviceRoleKey || !vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
    console.error("The push sender is missing a required Supabase or VAPID secret.");
    return jsonResponse({ error: "Push sender is not configured." }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
    const now = new Date();
    const staleClaimBefore = new Date(now.getTime() - 10 * 60 * 1000).toISOString();
    const oldDeliveryBefore = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const { error: staleClaimsError } = await supabase
      .from("push_notification_deliveries")
      .delete()
      .is("sent_at", null)
      .lt("created_at", staleClaimBefore);
    if (staleClaimsError) throw staleClaimsError;
    const { error: oldDeliveriesError } = await supabase
      .from("push_notification_deliveries")
      .delete()
      .not("sent_at", "is", null)
      .lt("sent_at", oldDeliveryBefore);
    if (oldDeliveriesError) throw oldDeliveriesError;

    const { data: subscriptions, error: subscriptionsError } = await supabase
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth, time_zone")
      .limit(5000);
    if (subscriptionsError) throw subscriptionsError;

    const subscriptionsByUser = new Map<string, PushSubscriptionRow[]>();
    for (const subscription of (subscriptions ?? []) as PushSubscriptionRow[]) {
      const current = subscriptionsByUser.get(subscription.user_id) ?? [];
      current.push(subscription);
      subscriptionsByUser.set(subscription.user_id, current);
    }

    let sent = 0;
    let expired = 0;
    let failed = 0;
    for (const [userId, userSubscriptions] of subscriptionsByUser) {
      const [
        { data: profile, error: profileError },
        { data: reminders, error: remindersError },
        { data: sessions, error: sessionsError },
        { data: timetable, error: timetableError },
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select("notify_class_minutes, notify_deadline_day, notify_deadline_hour, notify_reading")
          .eq("id", userId)
          .maybeSingle(),
        supabase
          .from("reminders")
          .select("id, title, due_at, completed_at, snoozed_until")
          .eq("user_id", userId)
          .gte("due_at", now.toISOString())
          .lte("due_at", new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString())
          .order("due_at")
          .limit(500),
        supabase
          .from("reading_sessions")
          .select("id, scheduled_at, completed_at, started_at")
          .eq("user_id", userId)
          .gte("scheduled_at", now.toISOString())
          .lte("scheduled_at", new Date(now.getTime() + 30 * 60 * 1000).toISOString())
          .order("scheduled_at")
          .limit(500),
        supabase
          .from("timetable_entries")
          .select("id, course_code, day_of_week, start_time, repeat, one_off_date")
          .eq("user_id", userId)
          .limit(500),
      ]);
      const queryError = profileError ?? remindersError ?? sessionsError ?? timetableError;
      if (queryError) throw queryError;
      if (!profile) continue;

      for (const subscription of userSubscriptions) {
        const alerts = collectStudyAlerts({
          now,
          timeZone: subscription.time_zone,
          preferences: profile,
          reminders: reminders ?? [],
          sessions: sessions ?? [],
          timetable: timetable ?? [],
        });

        for (const alert of alerts) {
          const { data: claim, error: claimError } = await supabase
            .from("push_notification_deliveries")
            .insert({ subscription_id: subscription.id, alert_key: alert.key })
            .select("id")
            .maybeSingle();
          if (claimError?.code === "23505") continue;
          if (claimError) throw claimError;
          if (!claim) continue;

          try {
            await webpush.sendNotification(
              {
                endpoint: subscription.endpoint,
                keys: { p256dh: subscription.p256dh, auth: subscription.auth },
              },
              JSON.stringify({
                title: alert.title,
                body: alert.body,
                href: alert.href,
                tag: `study-bud-alert:${userId}:${alert.key}`,
              }),
              { TTL: 24 * 60 * 60 },
            );
          } catch (error) {
            const statusCode = pushStatusCode(error);
            if (statusCode === 404 || statusCode === 410) {
              const { error: deleteError } = await supabase
                .from("push_subscriptions")
                .delete()
                .eq("id", subscription.id);
              if (deleteError) throw deleteError;
              expired += 1;
              break;
            }

            const { error: releaseError } = await supabase
              .from("push_notification_deliveries")
              .delete()
              .eq("id", claim.id);
            if (releaseError) throw releaseError;
            console.error("A background push notification could not be sent.", error);
            failed += 1;
            continue;
          }

          const { error: sentError } = await supabase
            .from("push_notification_deliveries")
            .update({ sent_at: new Date().toISOString() })
            .eq("id", claim.id);
          if (sentError) throw sentError;
          sent += 1;
        }
      }
    }

    if (failed > 0) {
      return jsonResponse({ sent, expired, failed }, 502);
    }
    return jsonResponse({ sent, expired, failed });
  } catch (error) {
    console.error("The scheduled push-notification run failed.", error);
    return jsonResponse({ error: "The scheduled push-notification run failed." }, 500);
  }
});
