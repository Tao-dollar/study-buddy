import { useMemo, useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { BookOpen, Check, Clock3, Pause, Pencil, Play, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { AppHeader } from "@/components/layout/app-header";
import {
  ReadingGoalDialog,
  type ReadingGoalValues,
} from "@/components/reading/reading-goal-dialog";
import { ReadingClock } from "@/components/reading/reading-clock";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { readingErrorMessage } from "@/lib/reading-clock";
import { progressPercent, scheduleGoalSessions, startOfWeek } from "@/lib/reading-planner";
import { cn } from "@/lib/utils";

type ReadingGoal = Tables<"reading_goals">;
type ReadingSession = Tables<"reading_sessions">;

const goalsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["reading", "goals", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reading_goals")
        .select("*")
        .eq("user_id", userId)
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });

const sessionsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["reading", "sessions", userId],
    queryFn: async () => {
      const monday = startOfWeek(new Date());
      const { data, error } = await supabase
        .from("reading_sessions")
        .select("*")
        .eq("user_id", userId)
        .gte("scheduled_at", monday.toISOString())
        .order("scheduled_at")
        .limit(100);
      if (error) throw error;
      return data;
    },
  });

const activeSessionQuery = (userId: string) =>
  queryOptions({
    queryKey: ["reading", "active", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reading_sessions")
        .select("*")
        .eq("user_id", userId)
        .not("started_at", "is", null)
        .is("completed_at", null)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

export const Route = createFileRoute("/_authenticated/reading")({
  head: () => ({
    meta: [
      { title: "Reading planner — Study Bud" },
      {
        name: "description",
        content: "Set a reading rhythm, plan sessions and track weekly progress.",
      },
      { property: "og:title", content: "Reading planner — Study Bud" },
      {
        property: "og:description",
        content: "Set a reading rhythm, plan sessions and track weekly progress.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async ({ context }) => {
    const { data: profile } = await supabase
      .from("profiles")
      .select("onboarded")
      .eq("id", context.user.id)
      .maybeSingle();
    if (profile && !profile.onboarded) throw redirect({ to: "/onboarding" });
  },
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(goalsQuery(context.user.id));
    context.queryClient.ensureQueryData(sessionsQuery(context.user.id));
  },
  component: ReadingPage,
  errorComponent: ({ error }) => (
    <div
      role="alert"
      className="flex min-h-screen items-center justify-center bg-background px-6 text-center"
    >
      <p className="max-w-md text-muted-foreground">
        Your reading plan couldn&apos;t load: {readingErrorMessage(error)}
      </p>
    </div>
  ),
});

function dateLabel(value: string): string {
  return new Date(value).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function timeLabel(value: string): string {
  return new Date(value).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function ProgressRing({ value, label }: { value: number; label: string }) {
  return (
    <div
      className="relative grid size-20 shrink-0 place-items-center"
      role="img"
      aria-label={`${label}: ${value}%`}
    >
      <svg viewBox="0 0 36 36" className="size-full -rotate-90" aria-hidden="true">
        <circle
          cx="18"
          cy="18"
          r="15.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          className="text-secondary/40"
        />
        <circle
          cx="18"
          cy="18"
          r="15.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${value} 100`}
          className="text-primary"
        />
      </svg>
      <span className="absolute text-sm font-semibold text-foreground">{value}%</span>
    </div>
  );
}

function ReadingPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { data: goals } = useSuspenseQuery(goalsQuery(user.id));
  const { data: sessions } = useSuspenseQuery(sessionsQuery(user.id));
  const { data: activeSession } = useQuery(activeSessionQuery(user.id));
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ReadingGoal | null>(null);
  const activeGoals = useMemo(() => goals.filter((goal) => goal.active), [goals]);
  const activeIds = useMemo(() => new Set(activeGoals.map((goal) => goal.id)), [activeGoals]);
  const monday = startOfWeek(new Date());
  const weekEnd = new Date(monday);
  weekEnd.setDate(weekEnd.getDate() + 7);
  const weeklySessions = sessions.filter((session) => {
    const scheduled = new Date(session.scheduled_at);
    return (
      scheduled >= monday &&
      scheduled < weekEnd &&
      session.completed_at &&
      activeIds.has(session.goal_id ?? "")
    );
  });
  const weeklyTarget = activeGoals.reduce((total, goal) => total + goal.sessions_per_week, 0);
  const weeklyProgress = progressPercent(weeklySessions.length, weeklyTarget);
  const now = Date.now();
  const upcomingSessions = sessions.filter(
    (session) =>
      !session.completed_at &&
      !session.started_at &&
      activeIds.has(session.goal_id ?? "") &&
      new Date(session.scheduled_at).getTime() >= now,
  );

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["reading", "goals", user.id] }),
      queryClient.invalidateQueries({ queryKey: ["reading", "sessions", user.id] }),
      queryClient.invalidateQueries({ queryKey: ["reading", "active", user.id] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard", "streak", user.id] }),
    ]);
  }

  async function saveGoal(values: ReadingGoalValues, goalId: string | null) {
    let savedGoal: ReadingGoal;
    if (goalId) {
      const { data, error } = await supabase
        .from("reading_goals")
        .update(values)
        .eq("id", goalId)
        .select("*")
        .single();
      if (error) throw error;
      savedGoal = data;
      const { error: removeError } = await supabase
        .from("reading_sessions")
        .delete()
        .eq("goal_id", goalId)
        .is("completed_at", null)
        .gte("scheduled_at", new Date().toISOString());
      if (removeError) throw removeError;
    } else {
      const { data, error } = await supabase
        .from("reading_goals")
        .insert({ ...values, user_id: user.id })
        .select("*")
        .single();
      if (error) throw error;
      savedGoal = data;
    }

    const scheduled = scheduleGoalSessions({
      goalId: savedGoal.id,
      userId: user.id,
      minutesPerSession: savedGoal.minutes_per_session,
      sessionsPerWeek: savedGoal.sessions_per_week,
      preferredDays: savedGoal.preferred_days ?? [],
      preferredTime: savedGoal.preferred_time,
      from: new Date(),
    });
    const { error: scheduleError } = await supabase.from("reading_sessions").insert(scheduled);
    if (scheduleError) throw scheduleError;
    await refresh();
    toast.success(
      goalId
        ? "Reading goal updated and sessions replanned."
        : "Reading goal added — your sessions are ready.",
    );
  }

  async function completeSession(session: ReadingSession) {
    const goal = goals.find((item) => item.id === session.goal_id);
    const { error } = await supabase
      .from("reading_sessions")
      .update({
        completed_at: new Date().toISOString(),
        minutes_done: goal?.minutes_per_session ?? null,
      })
      .eq("id", session.id);
    if (error) {
      toast.error("Couldn't mark that session done — please try again.");
      return;
    }
    await refresh();
    toast.success("Session complete — lovely work.");
  }

  async function toggleGoal(goal: ReadingGoal) {
    const nextActive = !goal.active;
    const { error } = await supabase
      .from("reading_goals")
      .update({ active: nextActive })
      .eq("id", goal.id);
    if (error) {
      toast.error("Couldn't update that goal — please try again.");
      return;
    }
    if (nextActive) {
      const scheduled = scheduleGoalSessions({
        goalId: goal.id,
        userId: user.id,
        minutesPerSession: goal.minutes_per_session,
        sessionsPerWeek: goal.sessions_per_week,
        preferredDays: goal.preferred_days ?? [],
        preferredTime: goal.preferred_time,
        from: new Date(),
      });
      const { error: scheduleError } = await supabase.from("reading_sessions").insert(scheduled);
      if (scheduleError) {
        toast.error("Goal resumed, but the new sessions didn't save.");
      }
    } else {
      const { error: deleteError } = await supabase
        .from("reading_sessions")
        .delete()
        .eq("goal_id", goal.id)
        .is("completed_at", null)
        .gte("scheduled_at", new Date().toISOString());
      if (deleteError) toast.error("Goal paused, but some planned sessions remain.");
    }
    await refresh();
  }

  function openNewGoal() {
    setEditing(null);
    setDialogOpen(true);
  }

  function openEditGoal(goal: ReadingGoal) {
    setEditing(goal);
    setDialogOpen(true);
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-6 py-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">A little reading, regularly</p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-foreground">
              Reading planner
            </h1>
          </div>
          <Button onClick={openNewGoal} className="gap-2">
            <Plus className="size-4" /> New goal
          </Button>
        </header>

        <section
          className="mt-8 flex flex-wrap items-center gap-5 border-y py-5"
          aria-label="This week's reading progress"
        >
          <ProgressRing value={weeklyProgress} label="Weekly reading progress" />
          <div className="min-w-0 flex-1">
            <p className="font-display text-xl font-semibold text-foreground">This week</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {weeklySessions.length} of {weeklyTarget} planned sessions completed
            </p>
          </div>
          <div className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">
              {activeGoals.reduce(
                (total, goal) => total + goal.sessions_per_week * goal.minutes_per_session,
                0,
              )}
            </span>{" "}
            min planned
          </div>
        </section>

        <ReadingClock userId={user.id} />

        <section className="mt-9">
          <h2 className="font-display text-xl font-semibold text-foreground">Your goals</h2>
          {goals.length === 0 ? (
            <div className="mt-4 border-y border-dashed py-10 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-secondary/50 text-secondary-foreground">
                <BookOpen className="size-6" />
              </span>
              <p className="mt-4 font-display text-xl font-semibold text-foreground">
                Start with one course
              </p>
              <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                Choose a reading rhythm and your study sessions will land in the week ahead.
              </p>
              <Button onClick={openNewGoal} className="mt-5 gap-2">
                <Plus className="size-4" /> Add a reading goal
              </Button>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {goals.map((goal) => {
                const completed = weeklySessions.filter(
                  (session) => session.goal_id === goal.id,
                ).length;
                const percent = progressPercent(completed, goal.sessions_per_week);
                return (
                  <li
                    key={goal.id}
                    className={cn(
                      "flex flex-wrap items-center gap-4 border-b py-4",
                      !goal.active && "opacity-60",
                    )}
                  >
                    <ProgressRing value={percent} label={`${goal.course_code} progress`} />
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-lg font-semibold text-foreground">
                        {goal.course_code}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                        <span>
                          {completed} / {goal.sessions_per_week} sessions this week
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock3 className="size-3.5" />
                          {goal.minutes_per_session} min ·{" "}
                          {goal.preferred_time?.slice(0, 5) ?? "5:00 PM"}
                        </span>
                      </p>
                      {!goal.active && <p className="mt-1 text-xs text-muted-foreground">Paused</p>}
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${goal.course_code} goal`}
                        onClick={() => openEditGoal(goal)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`${goal.active ? "Pause" : "Resume"} ${goal.course_code} goal`}
                        onClick={() => void toggleGoal(goal)}
                      >
                        {goal.active ? <Pause className="size-4" /> : <Play className="size-4" />}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="mt-10">
          <div className="flex items-center gap-2">
            <Sparkles className="size-5 text-primary" />
            <h2 className="font-display text-xl font-semibold text-foreground">Coming up</h2>
          </div>
          {upcomingSessions.length === 0 ? (
            <p className="mt-4 border-y border-dashed py-6 text-sm text-muted-foreground">
              {activeGoals.length
                ? "No sessions left to do this week. Enjoy the breathing room."
                : "Add a reading goal to start planning sessions."}
            </p>
          ) : (
            <ul className="mt-3 divide-y">
              {upcomingSessions.map((session) => {
                const goal = goals.find((item) => item.id === session.goal_id);
                return (
                  <li key={session.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-foreground">
                        {goal?.course_code ?? "Reading session"}
                      </p>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {dateLabel(session.scheduled_at)} · {timeLabel(session.scheduled_at)}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-2"
                      disabled={Boolean(activeSession)}
                      onClick={() => void completeSession(session)}
                    >
                      <Check className="size-4" /> Done
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
      <ReadingGoalDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        goal={editing}
        onSave={saveGoal}
      />
    </div>
  );
}
