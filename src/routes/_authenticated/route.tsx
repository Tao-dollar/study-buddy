import { Outlet, createFileRoute, redirect, useLocation } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/layout/app-header";
import { collectStudyAlerts } from "@/lib/study-notifications";
import { applyAppearance, isAppTheme, isTextSize } from "@/lib/theme";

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
  const location = useLocation();
  const platformSettings = useQuery({
    queryKey: ["public", "app-settings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("app_settings")
        .select("maintenance_mode, maintenance_message")
        .eq("id", true)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    refetchInterval: 60_000,
  });

  useEffect(() => {
    let active = true;
    const syncTheme = async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("theme, text_size, reduce_motion")
        .eq("id", user.id)
        .maybeSingle();
      if (error) {
        console.error("Study Bud couldn't load your appearance preferences.", error);
        if (active) applyAppearance({ theme: "light" });
        return;
      }
      if (active) {
        applyAppearance({
          theme: data && isAppTheme(data.theme) ? data.theme : "light",
          textSize: data && isTextSize(data.text_size) ? data.text_size : "medium",
          reduceMotion: data?.reduce_motion ?? false,
        });
      }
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

  const isAdminRoute = location.pathname === "/admin" || location.pathname.startsWith("/admin/");
  if (platformSettings.data?.maintenance_mode && !isAdminRoute) {
    return (
      <div className="min-h-screen bg-background">
        <AppHeader />
        <main className="mx-auto flex max-w-2xl flex-col items-center px-6 py-24 text-center">
          <h1 className="font-display text-3xl font-semibold">Study Bud is under maintenance</h1>
          <p className="mt-4 text-muted-foreground">{platformSettings.data.maintenance_message}</p>
        </main>
      </div>
    );
  }

  return (
    <>
      <Outlet />
      {platformSettings.error && (
        <p
          role="alert"
          className="fixed inset-x-0 bottom-0 z-50 border-t bg-background px-4 py-2 text-center text-xs text-destructive"
        >
          Platform status couldn’t load: {platformSettings.error.message}
        </p>
      )}
    </>
  );
}
