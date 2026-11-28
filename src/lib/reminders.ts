import type { Enums, Tables } from "@/integrations/supabase/types";

export type Reminder = Tables<"reminders">;
export type ReminderKind = Enums<"reminder_kind">;
export type Priority = Enums<"priority_level">;
export type ReminderRepeat = Enums<"reminder_repeat">;

export const KIND_LABELS: Record<ReminderKind, string> = {
  assignment: "Assignment",
  test: "Test",
  exam: "Exam",
  deadline: "Deadline",
  custom: "Custom",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

export const PRIORITY_STYLES: Record<Priority, string> = {
  high: "bg-destructive/10 text-destructive",
  medium: "bg-accent/40 text-accent-foreground",
  low: "bg-secondary/50 text-secondary-foreground",
};

export type ReminderBucket = "overdue" | "today" | "upcoming" | "snoozed" | "done";

const DAY_MS = 86_400_000;

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function bucketFor(
  reminder: Pick<Reminder, "due_at" | "completed_at" | "snoozed_until">,
  now: Date,
): ReminderBucket {
  if (reminder.completed_at) return "done";
  if (reminder.snoozed_until && new Date(reminder.snoozed_until).getTime() > now.getTime()) {
    return "snoozed";
  }
  const due = new Date(reminder.due_at);
  if (due.getTime() < now.getTime()) return "overdue";
  if (startOfDay(due) === startOfDay(now)) return "today";
  return "upcoming";
}

export function byDueAsc(
  a: Pick<Reminder, "due_at">,
  b: Pick<Reminder, "due_at">,
): number {
  return new Date(a.due_at).getTime() - new Date(b.due_at).getTime();
}

export function byCompletedDesc(
  a: Pick<Reminder, "completed_at">,
  b: Pick<Reminder, "completed_at">,
): number {
  return (
    new Date(b.completed_at ?? 0).getTime() - new Date(a.completed_at ?? 0).getTime()
  );
}

/** Next occurrence of a repeating reminder, strictly after `from`. */
export function nextOccurrence(
  dueAt: string,
  repeat: ReminderRepeat,
  from: Date,
): string {
  const step = repeat === "daily" ? DAY_MS : repeat === "weekly" ? 7 * DAY_MS : 0;
  if (step === 0) return dueAt;
  let next = new Date(dueAt).getTime();
  if (Number.isNaN(next)) return dueAt;
  while (next <= from.getTime()) next += step;
  return new Date(next).toISOString();
}

export type SnoozePreset = {
  id: "hour" | "evening" | "tomorrow";
  label: string;
  until: (now: Date) => Date;
};

function atHour(base: Date, hour: number): Date {
  const d = new Date(base);
  d.setHours(hour, 0, 0, 0);
  return d;
}

export const SNOOZE_PRESETS: SnoozePreset[] = [
  { id: "hour", label: "In an hour", until: (now) => new Date(now.getTime() + 3_600_000) },
  {
    id: "evening",
    label: "This evening",
    until: (now) => {
      const evening = atHour(now, 18);
      return evening.getTime() > now.getTime()
        ? evening
        : atHour(new Date(startOfDay(now) + DAY_MS), 18);
    },
  },
  {
    id: "tomorrow",
    label: "Tomorrow morning",
    until: (now) => atHour(new Date(startOfDay(now) + DAY_MS), 9),
  },
];

export function friendlyDue(iso: string, now: Date = new Date()): string {
  const due = new Date(iso);
  const dayDiff = Math.round((startOfDay(due) - startOfDay(now)) / DAY_MS);
  const time = due.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (dayDiff < 0) {
    return `Overdue — ${due.toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
  }
  if (dayDiff === 0) {
    return due.getTime() < now.getTime() ? `Overdue — earlier today` : `Today, ${time}`;
  }
  if (dayDiff === 1) return `Tomorrow, ${time}`;
  return `${due.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}, ${time}`;
}

export function friendlySnoozed(untilIso: string, now: Date = new Date()): string {
  const until = new Date(untilIso);
  const dayDiff = Math.round((startOfDay(until) - startOfDay(now)) / DAY_MS);
  const time = until.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (dayDiff <= 0) return `Snoozed until ${time}`;
  if (dayDiff === 1) return `Snoozed until tomorrow, ${time}`;
  return `Snoozed until ${until.toLocaleDateString(undefined, { weekday: "short" })}, ${time}`;
}
