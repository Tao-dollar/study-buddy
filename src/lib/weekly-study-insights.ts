import { progressPercent, startOfWeek } from "@/lib/reading-planner";

export type CompletedStudySession = {
  completed_at: string | null;
  minutes_done: number | null;
};

export type ActiveStudyGoal = {
  sessions_per_week: number;
};

export type DailyStudyInsight = {
  date: Date;
  label: string;
  minutes: number;
  sessions: number;
};

export type WeeklyStudyInsights = {
  completedSessions: number;
  totalMinutes: number;
  weeklyTarget: number;
  progress: number;
  days: DailyStudyInsight[];
};

export function weeklyStudyInsights(
  sessions: CompletedStudySession[],
  goals: ActiveStudyGoal[],
  today: Date = new Date(),
): WeeklyStudyInsights {
  const weekStart = startOfWeek(today);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(date.getDate() + index);
    return {
      date,
      label: date.toLocaleDateString(undefined, { weekday: "short" }),
      minutes: 0,
      sessions: 0,
    };
  });

  let completedSessions = 0;
  let totalMinutes = 0;
  for (const session of sessions) {
    if (!session.completed_at) continue;
    const completedAt = new Date(session.completed_at);
    if (
      !Number.isFinite(completedAt.getTime()) ||
      completedAt < weekStart ||
      completedAt >= weekEnd
    ) {
      continue;
    }

    const dayIndex = (completedAt.getDay() + 6) % 7;
    const day = days[dayIndex];
    if (!day) continue;

    const minutes =
      typeof session.minutes_done === "number" && Number.isFinite(session.minutes_done)
        ? Math.max(0, session.minutes_done)
        : 0;
    day.sessions += 1;
    day.minutes += minutes;
    completedSessions += 1;
    totalMinutes += minutes;
  }

  const weeklyTarget = goals.reduce(
    (total, goal) =>
      total +
      (Number.isInteger(goal.sessions_per_week) && goal.sessions_per_week > 0
        ? goal.sessions_per_week
        : 0),
    0,
  );

  return {
    completedSessions,
    totalMinutes,
    weeklyTarget,
    progress: progressPercent(completedSessions, weeklyTarget),
    days,
  };
}
