export type ReadingScheduleInput = {
  goalId: string;
  userId: string;
  minutesPerSession: number;
  sessionsPerWeek: number;
  preferredDays: number[];
  preferredTime: string | null;
  from: Date;
};

export type ScheduledReadingSession = {
  goal_id: string;
  user_id: string;
  scheduled_at: string;
};

const DEFAULT_DAYS = [1, 3, 5];

export function startOfWeek(date: Date): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const daysFromMonday = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - daysFromMonday);
  return start;
}

/** Build the next week's reading slots, moving a missed time today to next week. */
export function scheduleGoalSessions(input: ReadingScheduleInput): ScheduledReadingSession[] {
  const selectedDays = [...new Set(input.preferredDays)]
    .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    .sort((a, b) => a - b);
  const days = selectedDays.length > 0 ? selectedDays : DEFAULT_DAYS;
  const [hours, minutes] = (input.preferredTime || "17:00").split(":").map(Number);
  const sessions: ScheduledReadingSession[] = [];

  for (let index = 0; index < input.sessionsPerWeek; index += 1) {
    const dayIndex = index % days.length;
    const repeatIndex = Math.floor(index / days.length);
    const day = days[dayIndex];
    if (day === undefined) continue;

    const date = new Date(input.from);
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + ((day - date.getDay() + 7) % 7));
    date.setHours((hours ?? 17) + repeatIndex * 2, minutes ?? 0, 0, 0);
    if (date.getTime() <= input.from.getTime()) date.setDate(date.getDate() + 7);

    sessions.push({
      goal_id: input.goalId,
      user_id: input.userId,
      scheduled_at: date.toISOString(),
    });
  }

  return sessions.sort(
    (a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime(),
  );
}

export function progressPercent(completed: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(100, Math.round((completed / target) * 100));
}

export function elapsedMinutes(startedAt: string, endedAt: Date): number {
  const start = Date.parse(startedAt);
  const end = endedAt.getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    throw new RangeError("Reading session timestamps must be valid and in order.");
  }
  return Math.max(1, Math.floor((end - start) / 60_000));
}
