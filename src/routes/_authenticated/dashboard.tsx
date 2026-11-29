import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { BookOpen, CalendarDays, Clock, Flame, Lightbulb, MapPin, Sparkles } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { AppHeader } from "@/components/layout/app-header";
import { ReadingClock } from "@/components/reading/reading-clock";
import { Button } from "@/components/ui/button";
import { friendlyDate, greetingFor, readingStreak } from "@/lib/greeting";
import { tipOfTheDay } from "@/lib/tips";
import { dailyVerseFor } from "@/lib/daily-verse";
import { startOfWeek } from "@/lib/reading-planner";
import { weeklyStudyInsights } from "@/lib/weekly-study-insights";

// day_of_week uses the JS convention: 0 = Sunday … 6 = Saturday.
function todayIso(): string {
  const d = new Date();
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

const todaysClassesQuery = (userId: string) =>
  queryOptions({
    queryKey: ["dashboard", "classes", userId, todayIso()],
    queryFn: async () => {
      const day = new Date().getDay();
      const { data, error } = await supabase
        .from("timetable_entries")
        .select("id, kind, course_code, title, venue, start_time, end_time, color")
        .eq("user_id", userId)
        .or(`and(repeat.eq.weekly,day_of_week.eq.${day}),one_off_date.eq.${todayIso()}`)
        .order("start_time");
      if (error) throw error;
      return data;
    },
  });

const upcomingDeadlinesQuery = (userId: string) =>
  queryOptions({
    queryKey: ["dashboard", "deadlines", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reminders")
        .select("id, kind, title, course_code, due_at, priority")
        .eq("user_id", userId)
        .is("completed_at", null)
        .order("due_at")
        .limit(5);
      if (error) throw error;
      return data;
    },
  });

const streakQuery = (userId: string) =>
  queryOptions({
    queryKey: ["dashboard", "streak", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reading_sessions")
        .select("completed_at")
        .eq("user_id", userId)
        .not("completed_at", "is", null)
        .order("completed_at");
      if (error) throw error;
      return readingStreak(
        (data ?? []).map((r) => r.completed_at).filter((d): d is string => d !== null),
      );
    },
  });

const weeklyInsightsQuery = (userId: string) => {
  const weekStart = startOfWeek(new Date());
  const weekKey = weekStart.toISOString().slice(0, 10);
  return queryOptions({
    queryKey: ["dashboard", "weekly-insights", userId, weekKey],
    queryFn: async () => {
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 7);
      const [sessionsResult, goalsResult] = await Promise.all([
        supabase
          .from("reading_sessions")
          .select("completed_at, minutes_done")
          .eq("user_id", userId)
          .not("completed_at", "is", null)
          .gte("completed_at", weekStart.toISOString())
          .lt("completed_at", weekEnd.toISOString()),
        supabase
          .from("reading_goals")
          .select("sessions_per_week")
          .eq("user_id", userId)
          .eq("active", true),
      ]);
      if (sessionsResult.error) throw sessionsResult.error;
      if (goalsResult.error) throw goalsResult.error;
      return weeklyStudyInsights(sessionsResult.data ?? [], goalsResult.data ?? []);
    },
  });
};

const dailyTipQuery = queryOptions({
  queryKey: ["public", "daily-tip", new Date().getDay()],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("daily_tips")
      .select("content")
      .eq("day_of_week", new Date().getDay())
      .eq("is_active", true)
      .maybeSingle();
    if (error) throw error;
    return data;
  },
});

const announcementsQuery = queryOptions({
  queryKey: ["public", "announcements"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("announcements")
      .select("id, title, body, created_at")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(5);
    if (error) throw error;
    return data;
  },
});

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Study Bud" },
      { name: "description", content: "Your Study Bud home for the week." },
      { property: "og:title", content: "Dashboard — Study Bud" },
      { property: "og:description", content: "Your Study Bud home for the week." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async ({ context }) => {
    const { data: profile } = await supabase
      .from("profiles")
      .select("name, onboarded")
      .eq("id", context.user.id)
      .maybeSingle();
    if (profile && !profile.onboarded) {
      throw redirect({ to: "/onboarding" });
    }
    return { profile };
  },
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(todaysClassesQuery(context.user.id));
    context.queryClient.ensureQueryData(upcomingDeadlinesQuery(context.user.id));
    context.queryClient.ensureQueryData(streakQuery(context.user.id));
    context.queryClient.ensureQueryData(weeklyInsightsQuery(context.user.id));
  },
  component: DashboardPage,
  errorComponent: ({ error }) => (
    <div
      role="alert"
      className="flex min-h-screen items-center justify-center bg-background px-6 text-center"
    >
      <p className="max-w-md text-muted-foreground">
        Your dashboard had a little wobble —{" "}
        {error instanceof Error ? error.message : String(error)}. A refresh usually sorts it.
      </p>
    </div>
  ),
});

function formatStudyTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours === 0) return `${remainingMinutes}m`;
  if (remainingMinutes === 0) return `${hours}h`;
  return `${hours}h ${remainingMinutes}m`;
}

function formatTime(value: string): string {
  const [h, m] = value.split(":");
  const date = new Date();
  date.setHours(Number(h), Number(m ?? 0), 0, 0);
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function friendlyDue(iso: string): string {
  const due = new Date(iso);
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dayDiff = Math.round((startOfDay(due) - startOfDay(now)) / 86_400_000);
  const time = due.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (dayDiff < 0)
    return `Overdue — ${due.toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
  if (dayDiff === 0) return `Today, ${time}`;
  if (dayDiff === 1) return `Tomorrow, ${time}`;
  return due.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

const PRIORITY_STYLES: Record<string, string> = {
  high: "bg-destructive/10 text-destructive",
  medium: "bg-accent/40 text-accent-foreground",
  low: "bg-secondary/50 text-secondary-foreground",
};

function DashboardPage() {
  const { profile, user } = Route.useRouteContext();
  const firstName = profile?.name?.split(" ")[0];

  const { data: classes } = useSuspenseQuery(todaysClassesQuery(user.id));
  const { data: deadlines } = useSuspenseQuery(upcomingDeadlinesQuery(user.id));
  const { data: streak } = useSuspenseQuery(streakQuery(user.id));
  const weeklyInsights = useQuery(weeklyInsightsQuery(user.id));
  const dailyTip = useQuery(dailyTipQuery);
  const announcements = useQuery(announcementsQuery);
  const verse = dailyVerseFor(new Date());

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <div className="mx-auto max-w-3xl px-6 py-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">{friendlyDate()}</p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-foreground">
              {greetingFor()}
              {firstName ? `, ${firstName}` : ""}
            </h1>
          </div>
        </header>

        {announcements.error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            Announcements couldn’t load: {announcements.error.message}
          </p>
        )}
        {announcements.data?.length ? (
          <section aria-label="Announcements" className="mt-5 space-y-3">
            {announcements.data.map((announcement) => (
              <article
                key={announcement.id}
                className="rounded-2xl border border-primary/20 bg-primary/5 p-4"
              >
                <h2 className="font-medium">{announcement.title}</h2>
                <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                  {announcement.body}
                </p>
              </article>
            ))}
          </section>
        ) : null}

        {/* Streak, tip, and verse of the day */}
        <section className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="flex items-center gap-4 rounded-2xl border bg-card p-5">
            <span className="flex size-12 items-center justify-center rounded-xl bg-accent/40 text-accent-foreground">
              <Flame className="size-6" />
            </span>
            <div>
              <p className="font-display text-2xl font-semibold text-foreground">
                {streak} {streak === 1 ? "day" : "days"}
              </p>
              <p className="text-sm text-muted-foreground">
                {streak > 0
                  ? "reading streak — lovely work"
                  : "reading streak — today could be day one"}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-4 rounded-2xl border bg-card p-5">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-secondary/50 text-secondary-foreground">
              <Lightbulb className="size-6" />
            </span>
            <div>
              <p className="text-sm font-medium text-foreground">Tip of the day</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {dailyTip.data?.content ?? tipOfTheDay()}
              </p>
              {dailyTip.error && (
                <p role="alert" className="mt-1 text-xs text-destructive">
                  The managed tip couldn’t load; showing the built-in tip instead.
                </p>
              )}
            </div>
          </div>
          <div className="flex items-start gap-4 rounded-2xl border bg-card p-5">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <BookOpen className="size-6" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Verse of the day</p>
              <p className="mt-1 text-sm italic text-muted-foreground">{verse.text}</p>
              <p className="mt-2 text-sm font-semibold text-foreground">{verse.reference}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                World English Bible · Public domain
              </p>
            </div>
          </div>
        </section>

        <section
          className="mt-6 rounded-2xl border bg-card p-5"
          aria-labelledby="weekly-insights-heading"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm text-muted-foreground">Monday–Sunday</p>
              <h2 id="weekly-insights-heading" className="mt-1 font-display text-xl font-semibold">
                Your study this week
              </h2>
            </div>
            {weeklyInsights.data ? (
              <div className="text-right">
                <p className="font-display text-2xl font-semibold">
                  {formatStudyTime(weeklyInsights.data.totalMinutes)}
                </p>
                <p className="text-sm text-muted-foreground">study time logged</p>
              </div>
            ) : null}
          </div>

          {weeklyInsights.isPending ? (
            <p className="mt-5 text-sm text-muted-foreground">Loading your weekly insights…</p>
          ) : weeklyInsights.error ? (
            <p role="alert" className="mt-5 text-sm text-destructive">
              Weekly insights couldn’t load: {weeklyInsights.error.message}
            </p>
          ) : weeklyInsights.data ? (
            <>
              <div className="mt-5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <p className="text-lg font-semibold">
                  {weeklyInsights.data.completedSessions}{" "}
                  {weeklyInsights.data.completedSessions === 1 ? "session" : "sessions"} completed
                </p>
                {weeklyInsights.data.weeklyTarget > 0 ? (
                  <p className="text-sm text-muted-foreground">
                    of {weeklyInsights.data.weeklyTarget} planned this week
                  </p>
                ) : (
                  <Link to="/reading" className="text-sm font-medium text-primary hover:underline">
                    Set a weekly reading goal
                  </Link>
                )}
              </div>
              {weeklyInsights.data.weeklyTarget > 0 && (
                <div
                  className="mt-2 h-2 overflow-hidden rounded-full bg-secondary"
                  role="progressbar"
                  aria-label="Weekly reading goal progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={weeklyInsights.data.progress}
                >
                  <div
                    className="h-full rounded-full bg-primary transition-[width]"
                    style={{ width: `${weeklyInsights.data.progress}%` }}
                  />
                </div>
              )}
              <ul className="mt-5 grid grid-cols-7 gap-2" aria-label="Daily study time this week">
                {weeklyInsights.data.days.map((day) => {
                  const maxMinutes = Math.max(
                    1,
                    ...weeklyInsights.data.days.map((item) => item.minutes),
                  );
                  const barHeight =
                    day.minutes > 0 ? `${Math.max(5, (day.minutes / maxMinutes) * 100)}%` : "0%";
                  return (
                    <li key={day.date.toISOString()} className="min-w-0 text-center">
                      <span className="text-xs text-muted-foreground">{day.label}</span>
                      <div className="mt-2 flex h-20 items-end justify-center rounded-md bg-secondary/30 px-1">
                        <div
                          className="w-full max-w-8 rounded-t-md bg-primary"
                          style={{ height: barHeight }}
                          aria-hidden="true"
                        />
                      </div>
                      <span className="mt-1 block truncate text-xs font-medium">
                        {formatStudyTime(day.minutes)}
                      </span>
                      <span className="sr-only">
                        {day.sessions} completed {day.sessions === 1 ? "session" : "sessions"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}
        </section>

        <ReadingClock userId={user.id} />

        {/* Today's classes */}
        <section className="mt-10">
          <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-foreground">
            <CalendarDays className="size-5 text-primary" />
            Today's classes
          </h2>
          {classes.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed bg-card/60 p-6 text-center">
              <p className="text-muted-foreground">
                Nothing on the timetable today — a lovely chance to breathe.
              </p>
              <Button asChild variant="outline" size="sm" className="mt-3">
                <Link to="/timetable">Open your timetable</Link>
              </Button>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {classes.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center gap-4 rounded-2xl border bg-card p-4"
                >
                  <span
                    className="h-12 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: entry.color }}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-foreground">
                      {entry.course_code}
                      {entry.title ? ` — ${entry.title}` : ""}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3.5" />
                        {formatTime(entry.start_time)} – {formatTime(entry.end_time)}
                      </span>
                      {entry.venue && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3.5" />
                          {entry.venue}
                        </span>
                      )}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-secondary/50 px-2.5 py-1 text-xs font-medium capitalize text-secondary-foreground">
                    {entry.kind}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Upcoming deadlines */}
        <section className="mt-10">
          <div className="flex items-center justify-between gap-4">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-foreground">
              <BookOpen className="size-5 text-primary" />
              Coming up
            </h2>
            <Link
              to="/reminders"
              className="text-sm font-medium text-primary transition-colors hover:text-primary/80"
            >
              See all
            </Link>
          </div>
          {deadlines.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed bg-card/60 p-6 text-center">
              <p className="flex items-center justify-center gap-2 text-muted-foreground">
                <Sparkles className="size-4 text-primary" />
                All clear — no deadlines on the horizon. Enjoy the calm.
              </p>
              <Button asChild variant="outline" size="sm" className="mt-3">
                <Link to="/reminders">Add a reminder</Link>
              </Button>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {deadlines.map((reminder) => (
                <li
                  key={reminder.id}
                  className="flex items-center gap-4 rounded-2xl border bg-card p-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-foreground">
                      {reminder.title}
                      {reminder.course_code ? (
                        <span className="ml-2 text-sm text-muted-foreground">
                          {reminder.course_code}
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {friendlyDue(reminder.due_at)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium capitalize ${PRIORITY_STYLES[reminder.priority] ?? PRIORITY_STYLES["medium"]}`}
                  >
                    {reminder.priority}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
