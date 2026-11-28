import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Bell, BellOff, BookOpen, Check, CheckCheck, Clock3 } from "lucide-react";
import { toast } from "sonner";

import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type NotificationRow = Tables<"notifications">;
type ReminderRow = Tables<"reminders">;
type GoalRow = Tables<"reading_goals">;

const inboxQuery = (userId: string) =>
  queryOptions({
    queryKey: ["notifications", userId],
    queryFn: async () => {
      const [
        { data: notifications, error: notificationsError },
        { data: reminders, error: remindersError },
        { data: sessions, error: sessionsError },
        { data: goals, error: goalsError },
        { data: profile, error: profileError },
      ] = await Promise.all([
        supabase
          .from("notifications")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(50),
        supabase
          .from("reminders")
          .select("id, title, due_at, completed_at, snoozed_until")
          .eq("user_id", userId)
          .is("completed_at", null)
          .order("due_at")
          .limit(20),
        supabase
          .from("reading_sessions")
          .select("id, goal_id, scheduled_at, completed_at")
          .eq("user_id", userId)
          .is("completed_at", null)
          .gte("scheduled_at", new Date().toISOString())
          .order("scheduled_at")
          .limit(20),
        supabase.from("reading_goals").select("id, course_code, active").eq("user_id", userId),
        supabase
          .from("profiles")
          .select("notify_deadline_day, notify_deadline_hour, notify_reading")
          .eq("id", userId)
          .maybeSingle(),
      ]);
      const error =
        notificationsError ?? remindersError ?? sessionsError ?? goalsError ?? profileError;
      if (error) throw error;
      return {
        notifications: notifications ?? [],
        reminders: reminders ?? [],
        sessions: sessions ?? [],
        goals: goals ?? [],
        profile,
      };
    },
  });

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications — Study Bud" },
      {
        name: "description",
        content: "See your recent updates, deadlines and planned reading sessions.",
      },
      { property: "og:title", content: "Notifications — Study Bud" },
      {
        property: "og:description",
        content: "See your recent updates, deadlines and planned reading sessions.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async ({ context }) => {
    const { data } = await supabase
      .from("profiles")
      .select("onboarded")
      .eq("id", context.user.id)
      .maybeSingle();
    if (data && !data.onboarded) throw redirect({ to: "/onboarding" });
  },
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(inboxQuery(context.user.id));
  },
  component: NotificationsPage,
});

type InboxItem = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  kind: "message" | "deadline" | "reading";
  unread: boolean;
  href: "/reminders" | "/reading" | null;
  source?: NotificationRow;
};

type PushStatus =
  "checking" | "enabled" | "disabled" | "unsupported" | "missing-key" | "development";

function decodeVapidPublicKey(value: string): ArrayBuffer {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < raw.length; index += 1) {
    bytes[index] = raw.charCodeAt(index);
  }
  return buffer;
}

function labelDate(date: string) {
  return new Date(date).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function NotificationsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(inboxQuery(user.id));
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [pushStatus, setPushStatus] = useState<PushStatus>("checking");
  const [busy, setBusy] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const vapidPublicKey = import.meta.env["VITE_VAPID_PUBLIC_KEY"];

  useEffect(() => {
    let active = true;
    setPermission("Notification" in window ? window.Notification.permission : "unsupported");

    async function checkPushStatus() {
      if (
        !("Notification" in window) ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window)
      ) {
        setPushStatus("unsupported");
        return;
      }
      if (!vapidPublicKey) {
        setPushStatus("missing-key");
        return;
      }
      if (import.meta.env.DEV) {
        setPushStatus("development");
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        if (active) setPushStatus("disabled");
        return;
      }

      const { data: savedSubscription, error } = await supabase
        .from("push_subscriptions")
        .select("id")
        .eq("user_id", user.id)
        .eq("endpoint", subscription.endpoint)
        .maybeSingle();
      if (error) throw error;
      if (active) setPushStatus(savedSubscription ? "enabled" : "disabled");
    }

    void checkPushStatus().catch((error: unknown) => {
      console.error("Study Bud couldn't check background notification status.", error);
      if (active) {
        setPushStatus("disabled");
        toast.error("Background notification status couldn't be checked. Try refreshing.");
      }
    });

    return () => {
      active = false;
    };
  }, [user.id, vapidPublicKey]);

  const items = useMemo(() => {
    const messages: InboxItem[] = data.notifications.map((item) => ({
      id: item.id,
      title: item.title,
      body: item.body ?? "A new update for your study week.",
      createdAt: item.created_at,
      kind: "message",
      unread: !item.read_at,
      href: null,
      source: item,
    }));
    const reminders: InboxItem[] = data.reminders
      .filter((item) => !item.snoozed_until || new Date(item.snoozed_until) <= new Date())
      .map((item) => ({
        id: `reminder-${item.id}`,
        title: item.title,
        body: `Due ${labelDate(item.due_at)}`,
        createdAt: item.due_at,
        kind: "deadline",
        unread: true,
        href: "/reminders",
      }));
    const goals = new Map(
      data.goals.filter((goal) => goal.active).map((goal) => [goal.id, goal.course_code]),
    );
    const readings: InboxItem[] = data.sessions
      .filter((item) => item.goal_id && goals.has(item.goal_id))
      .map((item) => ({
        id: `reading-${item.id}`,
        title: `${goals.get(item.goal_id ?? "") ?? "Reading"} study session`,
        body: `Planned for ${labelDate(item.scheduled_at)}`,
        createdAt: item.scheduled_at,
        kind: "reading",
        unread: true,
        href: "/reading",
      }));
    return [...messages, ...reminders, ...readings].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [data]);

  async function enableNotifications() {
    if (
      !vapidPublicKey ||
      !("Notification" in window) ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      toast.error("Background notifications aren't available in this browser or deployment.");
      return;
    }

    setPushBusy(true);
    try {
      const next = await window.Notification.requestPermission();
      setPermission(next);
      if (next === "denied") {
        toast.message("Notifications are blocked in your browser settings.");
        return;
      }
      if (next !== "granted") return;

      const registration = await navigator.serviceWorker.ready;
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeVapidPublicKey(vapidPublicKey),
        }));
      const subscriptionKeys = subscription.toJSON().keys;
      const p256dh = subscriptionKeys?.["p256dh"];
      const auth = subscriptionKeys?.["auth"];
      if (!p256dh || !auth) {
        throw new Error("The browser returned an incomplete push subscription.");
      }

      const { error } = await supabase.from("push_subscriptions").upsert(
        {
          user_id: user.id,
          endpoint: subscription.endpoint,
          p256dh,
          auth,
          time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        },
        { onConflict: "endpoint" },
      );
      if (error) throw error;

      setPushStatus("enabled");
      toast.success("Background alerts are on, even when Study Bud is closed.");
    } catch (error) {
      console.error("Study Bud couldn't enable background notifications.", error);
      toast.error("Background alerts couldn't be enabled. Please try again.");
    } finally {
      setPushBusy(false);
    }
  }

  async function disableNotifications() {
    setPushBusy(true);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        const { error } = await supabase
          .from("push_subscriptions")
          .delete()
          .eq("user_id", user.id)
          .eq("endpoint", subscription.endpoint);
        if (error) throw error;
        await subscription.unsubscribe();
      }

      setPushStatus("disabled");
      toast.success("Background alerts are off.");
    } catch (error) {
      console.error("Study Bud couldn't disable background notifications.", error);
      toast.error("Background alerts couldn't be turned off. Please try again.");
    } finally {
      setPushBusy(false);
    }
  }

  async function markRead(id: string) {
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", user.id);
    if (error) {
      toast.error("Couldn't mark that as read — please try once more.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["notifications", user.id] });
  }

  async function markAllRead() {
    setBusy(true);
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .is("read_at", null);
    setBusy(false);
    if (error) {
      toast.error("Couldn't clear the unread updates — try again.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["notifications", user.id] });
  }

  const unreadMessages = data.notifications.filter((item) => !item.read_at).length;

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-6 py-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Your study-week updates</p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-foreground">
              Notifications
            </h1>
          </div>
          {unreadMessages > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              disabled={busy}
              onClick={() => void markAllRead()}
            >
              <CheckCheck className="size-4" /> Mark updates read
            </Button>
          )}
        </header>

        <section className="mt-7 flex flex-wrap items-center gap-4 border-y py-4">
          <span className="flex size-10 items-center justify-center rounded-full bg-secondary/50 text-secondary-foreground">
            <Bell className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-medium text-foreground">Background browser notifications</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {permission === "denied"
                ? "Blocked by your browser. Re-enable notifications in your browser's site settings."
                : pushStatus === "enabled"
                  ? "Background alerts are on. Your browser can show class, reading and deadline reminders while Study Bud is closed."
                  : pushStatus === "unsupported"
                    ? "Background notifications aren't supported in this browser."
                    : pushStatus === "missing-key"
                      ? "Background notifications need to be configured by the app administrator."
                      : pushStatus === "development"
                        ? "Background notifications can be enabled on the deployed site, not the development server."
                        : "Turn on background alerts to get a nudge for classes, reading sessions and deadlines, even when Study Bud is closed."}
            </p>
          </div>
          {pushStatus === "enabled" ? (
            <Button
              size="sm"
              variant="outline"
              disabled={pushBusy}
              onClick={() => void disableNotifications()}
            >
              {pushBusy ? "Turning off…" : "Turn off"}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="gap-2"
              disabled={pushBusy || permission === "denied" || pushStatus !== "disabled"}
              onClick={() => void enableNotifications()}
            >
              {permission === "denied" || pushStatus === "unsupported" ? (
                <BellOff className="size-4" />
              ) : (
                <Bell className="size-4" />
              )}
              {pushBusy
                ? "Enabling…"
                : permission === "denied"
                  ? "Blocked"
                  : pushStatus === "checking"
                    ? "Checking…"
                    : pushStatus === "development"
                      ? "Use deployed site"
                      : pushStatus === "missing-key"
                        ? "Not configured"
                        : pushStatus === "unsupported"
                          ? "Unavailable"
                          : "Turn on"}
            </Button>
          )}
        </section>

        {permission === "granted" && (
          <div className="mt-4 flex flex-wrap items-center gap-4 border-b pb-4 text-sm">
            <span className="flex-1 text-muted-foreground">Reading reminders</span>
            <Switch
              checked={data.profile?.notify_reading ?? true}
              aria-label="Reading notifications are managed in settings"
              disabled
            />
            <Link to="/settings" className="text-primary underline-offset-4 hover:underline">
              Settings
            </Link>
          </div>
        )}

        {items.length === 0 ? (
          <div className="mt-10 border-y border-dashed py-12 text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-secondary/50 text-secondary-foreground">
              <Bell className="size-6" />
            </span>
            <p className="mt-4 font-display text-xl font-semibold text-foreground">
              You're all caught up
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              New updates and your upcoming study plans will appear here.
            </p>
          </div>
        ) : (
          <ul className="mt-5 divide-y">
            {items.map((item) => {
              const Icon =
                item.kind === "reading" ? BookOpen : item.kind === "deadline" ? Clock3 : Bell;
              const content = (
                <>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary/40 text-secondary-foreground">
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-foreground">{item.title}</span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">{item.body}</span>
                  </span>
                  {item.unread && (
                    <span
                      className="mt-1 size-2 shrink-0 rounded-full bg-primary"
                      aria-label="Unread"
                    />
                  )}
                </>
              );
              return (
                <li key={item.id} className="flex items-center gap-3 py-4">
                  {item.href ? (
                    <Link
                      to={item.href}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      {content}
                    </Link>
                  ) : (
                    <div className="flex min-w-0 flex-1 items-center gap-3">{content}</div>
                  )}
                  {item.source && item.unread && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Mark ${item.title} read`}
                      onClick={() => void markRead(item.source?.id ?? "")}
                    >
                      <Check className="size-4" />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-6 text-xs text-muted-foreground">
          Browser alerts work while Study Bud is open; system updates stay available in this inbox.
        </p>
      </main>
    </div>
  );
}
