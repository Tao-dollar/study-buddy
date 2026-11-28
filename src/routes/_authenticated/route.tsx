import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect } from "react";

import { supabase } from "@/integrations/supabase/client";
import { collectStudyAlerts } from "@/lib/study-notifications";
import { applyTheme } from "@/lib/theme";

// Integration-managed gate: everything under _authenticated requires a
// signed-in user. Client-only because the session lives in localStorage.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      throw redirect({ to: "/auth", search: { redirect: location.href } });
    }
    return { user: data.user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { user } = Route.useRouteContext();

  useEffect(() => {
    let active = true;
    const syncTheme = async () => {
      const { data } = await supabase
        .from("profiles")
        .select("theme")
        .eq("id", user.id)
        .maybeSingle();
      if (active) applyTheme(data?.theme === "dark" ? "dark" : "light");
    };
    void syncTheme();
    return () => {
      active = false;
    };
  }, [user.id]);

  useEffect(() => {
    let active = true;
    let checking = false;

    async function checkForAlerts() {
      if (
        !active ||
        checking ||
        !("Notification" in window) ||
        window.Notification.permission !== "granted"
      ) {
        return;
      }

      checking = true;
      try {
        const now = new Date();
        const [profileResult, remindersResult, sessionsResult, timetableResult] = await Promise.all(
          [
            supabase
              .from("profiles")
              .select(
                "notify_class_minutes, notify_deadline_day, notify_deadline_hour, notify_reading",
              )
              .eq("id", user.id)
              .maybeSingle(),
            supabase
              .from("reminders")
              .select("id, title, due_at, completed_at, snoozed_until")
              .eq("user_id", user.id)
              .is("completed_at", null)
              .gte("due_at", now.toISOString())
              .order("due_at")
              .limit(100),
            supabase
              .from("reading_sessions")
              .select("id, scheduled_at, completed_at, started_at")
              .eq("user_id", user.id)
              .is("completed_at", null)
              .is("started_at", null)
              .gte("scheduled_at", now.toISOString())
              .order("scheduled_at")
              .limit(100),
            supabase
              .from("timetable_entries")
              .select("id, course_code, day_of_week, start_time, repeat, one_off_date")
              .eq("user_id", user.id),
          ],
        );
        const error = [
          profileResult.error,
          remindersResult.error,
          sessionsResult.error,
          timetableResult.error,
        ].find(Boolean);
        if (error) {
          console.error("Study Bud couldn't check scheduled notifications.", error);
          return;
        }
        if (!active || !profileResult.data) return;

        const alerts = collectStudyAlerts({
          now,
          preferences: profileResult.data,
          reminders: remindersResult.data ?? [],
          sessions: sessionsResult.data ?? [],
          timetable: timetableResult.data ?? [],
        });
        for (const alert of alerts) {
          const storageKey = `study-bud-alert:${user.id}:${alert.key}`;
          if (window.localStorage.getItem(storageKey)) continue;
          const notification = new window.Notification(alert.title, {
            body: alert.body,
            tag: storageKey,
          });
          notification.onclick = () => {
            window.focus();
            window.location.assign(alert.href);
            notification.close();
          };
          window.localStorage.setItem(storageKey, now.toISOString());
        }
      } finally {
        checking = false;
      }
    }

    const reportError = (error: unknown) => {
      console.error("Study Bud scheduled notifications failed.", error);
    };
    void checkForAlerts().catch(reportError);
    const interval = window.setInterval(() => {
      void checkForAlerts().catch(reportError);
    }, 60_000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [user.id]);

  return <Outlet />;
}
