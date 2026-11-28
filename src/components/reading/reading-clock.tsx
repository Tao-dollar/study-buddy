import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Clock3, Loader2, Play, Square } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { elapsedMinutes, startOfWeek } from "@/lib/reading-planner";
import { readingErrorMessage } from "@/lib/reading-clock";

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
      const { data, error } = await supabase
        .from("reading_sessions")
        .select("*")
        .eq("user_id", userId)
        .gte("scheduled_at", startOfWeek(new Date()).toISOString())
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

function elapsedLabel(startedAt: string, now: number): string {
  const elapsedSeconds = Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000));
  const hours = Math.floor(elapsedSeconds / 3600);
  const minutes = Math.floor((elapsedSeconds % 3600) / 60);
  const seconds = elapsedSeconds % 60;
  return [hours, minutes, seconds].map((part) => `${part}`.padStart(2, "0")).join(":");
}

function timeLabel(value: string): string {
  return new Date(value).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ReadingClock({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const goalsQueryResult = useQuery(goalsQuery(userId));
  const sessionsQueryResult = useQuery(sessionsQuery(userId));
  const activeSessionQueryResult = useQuery(activeSessionQuery(userId));
  const [selectedGoalIdState, setSelectedGoalId] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const goals = goalsQueryResult.data ?? [];
  const sessions = sessionsQueryResult.data ?? [];
  const activeSession = activeSessionQueryResult.data ?? null;
  const activeGoals = goals.filter((goal) => goal.active);
  const selectedGoalId = activeGoals.some((goal) => goal.id === selectedGoalIdState)
    ? selectedGoalIdState
    : (activeGoals[0]?.id ?? "");
  const activeGoal = activeSession
    ? goals.find((goal) => goal.id === activeSession.goal_id)
    : undefined;

  useEffect(() => {
    if (!activeSession?.started_at) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [activeSession?.id, activeSession?.started_at]);

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["reading", "goals", userId] }),
      queryClient.invalidateQueries({ queryKey: ["reading", "sessions", userId] }),
      queryClient.invalidateQueries({ queryKey: ["reading", "active", userId] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard", "streak", userId] }),
    ]);
  }

  async function clockIn() {
    const goal = activeGoals.find((item) => item.id === selectedGoalId);
    if (!goal || activeSession) return;
    setBusy(true);
    try {
      const startedAt = new Date().toISOString();
      const pendingSession = sessions
        .filter(
          (session) => session.goal_id === goal.id && !session.completed_at && !session.started_at,
        )
        .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime())[0];
      const result = pendingSession
        ? await supabase
            .from("reading_sessions")
            .update({ scheduled_at: startedAt, started_at: startedAt })
            .eq("id", pendingSession.id)
            .eq("user_id", userId)
            .is("started_at", null)
            .is("completed_at", null)
            .select("id")
            .maybeSingle()
        : await supabase
            .from("reading_sessions")
            .insert({
              goal_id: goal.id,
              user_id: userId,
              scheduled_at: startedAt,
              started_at: startedAt,
            })
            .select("id")
            .single();

      if (result.error || !result.data) {
        if (result.error)
          console.error("Study Bud couldn't start a reading session.", result.error);
        toast.error("Couldn't clock in — please try again.");
        return;
      }

      await refresh();
      setNow(Date.now());
      toast.success(`Clocked in to ${goal.course_code} reading.`);
    } catch (error) {
      console.error("Study Bud couldn't start a reading session.", error);
      toast.error("Couldn't clock in — please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function clockOut() {
    if (!activeSession?.started_at) return;
    setBusy(true);
    try {
      const completedAt = new Date();
      const { error } = await supabase
        .from("reading_sessions")
        .update({
          completed_at: completedAt.toISOString(),
          minutes_done: elapsedMinutes(activeSession.started_at, completedAt),
        })
        .eq("id", activeSession.id)
        .eq("user_id", userId)
        .is("completed_at", null);
      if (error) {
        console.error("Study Bud couldn't finish a reading session.", error);
        toast.error("Couldn't clock out — please try again.");
        return;
      }
      await refresh();
      toast.success("Clocked out — your reading time has been saved.");
    } catch (error) {
      console.error("Study Bud couldn't finish a reading session.", error);
      toast.error("Couldn't clock out — please try again.");
    } finally {
      setBusy(false);
    }
  }

  const queryError =
    goalsQueryResult.error ?? sessionsQueryResult.error ?? activeSessionQueryResult.error;
  const loading =
    goalsQueryResult.isPending ||
    sessionsQueryResult.isPending ||
    activeSessionQueryResult.isPending;

  return (
    <section
      className="mt-6 rounded-2xl border bg-card p-5"
      aria-label="Reading clock"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Clock3 className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-semibold text-foreground">Reading clock</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeSession?.started_at
              ? `${activeGoal?.course_code ?? "Reading"} · Started at ${timeLabel(activeSession.started_at)}`
              : "Tap Clock in to start tracking your reading, then Clock out when you’re done to save your time."}
          </p>
        </div>
        {activeSession?.started_at ? (
          <>
            <p className="font-mono text-xl font-semibold tabular-nums text-foreground">
              {elapsedLabel(activeSession.started_at, now)}
            </p>
            <Button disabled={busy} onClick={() => void clockOut()} className="gap-2">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Square className="size-4" />}
              Clock out
            </Button>
          </>
        ) : null}
      </div>

      {!activeSession?.started_at && !queryError && !loading && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {activeGoals.length > 0 ? (
            <>
              <Select value={selectedGoalId} onValueChange={setSelectedGoalId}>
                <SelectTrigger className="min-w-48 flex-1 sm:max-w-xs" aria-label="Reading goal">
                  <SelectValue placeholder="Choose a reading goal" />
                </SelectTrigger>
                <SelectContent>
                  {activeGoals.map((goal) => (
                    <SelectItem key={goal.id} value={goal.id}>
                      {goal.course_code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                disabled={busy || !selectedGoalId}
                onClick={() => void clockIn()}
                className="gap-2"
              >
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
                Clock in
              </Button>
            </>
          ) : (
            <>
              <span className="flex-1 text-sm text-muted-foreground">
                Add a reading goal before clocking in.
              </span>
              <Button asChild variant="outline" className="gap-2">
                <Link to="/reading">
                  <BookOpen className="size-4" />
                  Create a reading goal
                </Link>
              </Button>
            </>
          )}
        </div>
      )}

      {loading && (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading your reading goals…
        </p>
      )}
      {queryError && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {readingErrorMessage(queryError)}
        </p>
      )}
    </section>
  );
}
