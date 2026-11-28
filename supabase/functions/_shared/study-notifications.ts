export type StudyAlert = {
  key: string;
  title: string;
  body: string;
  href: "/timetable" | "/reminders" | "/reading";
};

export type StudyNotificationInput = {
  now: Date;
  timeZone?: string;
  preferences: {
    notify_class_minutes: number;
    notify_deadline_day: boolean;
    notify_deadline_hour: boolean;
    notify_reading: boolean;
  };
  reminders: {
    id: string;
    title: string;
    due_at: string;
    completed_at: string | null;
    snoozed_until: string | null;
  }[];
  sessions: {
    id: string;
    scheduled_at: string;
    completed_at: string | null;
    started_at: string | null;
  }[];
  timetable: {
    id: string;
    course_code: string;
    day_of_week: number;
    start_time: string;
    repeat: "weekly" | "once";
    one_off_date: string | null;
  }[];
};

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function resolveTimeZone(timeZone?: string): string {
  const candidate = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return candidate;
  } catch {
    return "UTC";
  }
}

function dateParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    year: Number(values["year"]),
    month: Number(values["month"]),
    day: Number(values["day"]),
  };
}

function localDateTime(year: number, month: number, day: number, time: string, timeZone: string) {
  const [hours, minutes] = time.split(":").map(Number);
  const targetAsUtc = Date.UTC(year, month - 1, day, hours ?? 0, minutes ?? 0);
  let timestamp = targetAsUtc;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  });

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = Object.fromEntries(
      formatter.formatToParts(new Date(timestamp)).map(({ type, value }) => [type, value]),
    );
    const localAsUtc = Date.UTC(
      Number(parts["year"]),
      Number(parts["month"]) - 1,
      Number(parts["day"]),
      Number(parts["hour"]),
      Number(parts["minute"]),
    );
    const adjustment = targetAsUtc - localAsUtc;
    if (adjustment === 0) break;
    timestamp += adjustment;
  }

  return new Date(timestamp);
}

function nextClassStart(
  entry: StudyNotificationInput["timetable"][number],
  now: Date,
  timeZone: string,
): Date | null {
  if (entry.repeat === "once") {
    if (!entry.one_off_date) return null;
    const [year, month, day] = entry.one_off_date.split("-").map(Number);
    if (!year || !month || !day) return null;
    const start = localDateTime(year, month, day, entry.start_time, timeZone);
    return start > now ? start : null;
  }

  const today = dateParts(now, timeZone);
  const todayUtc = Date.UTC(today.year, today.month - 1, today.day);
  for (let offset = 0; offset <= 7; offset += 1) {
    const date = new Date(todayUtc + offset * DAY_MS);
    if (date.getUTCDay() !== entry.day_of_week) continue;
    const start = localDateTime(
      date.getUTCFullYear(),
      date.getUTCMonth() + 1,
      date.getUTCDate(),
      entry.start_time,
      timeZone,
    );
    if (start > now) return start;
  }
  return null;
}

function formatTime(date: Date, timeZone: string): string {
  return date.toLocaleTimeString(undefined, {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  });
}

export function collectStudyAlerts({
  now,
  timeZone: requestedTimeZone,
  preferences,
  reminders,
  sessions,
  timetable,
}: StudyNotificationInput): StudyAlert[] {
  const timeZone = resolveTimeZone(requestedTimeZone);
  const alerts: StudyAlert[] = [];

  for (const reminder of reminders) {
    if (
      reminder.completed_at ||
      (reminder.snoozed_until && new Date(reminder.snoozed_until) > now)
    ) {
      continue;
    }

    const dueAt = new Date(reminder.due_at);
    const timeUntilDue = dueAt.getTime() - now.getTime();
    if (timeUntilDue < 0) continue;

    if (preferences.notify_deadline_day && timeUntilDue <= DAY_MS) {
      alerts.push({
        key: `deadline-day:${reminder.id}:${reminder.due_at}`,
        title: "Deadline coming up",
        body: `${reminder.title} is due ${formatTime(dueAt, timeZone)}.`,
        href: "/reminders",
      });
    }
    if (preferences.notify_deadline_hour && timeUntilDue <= HOUR_MS) {
      alerts.push({
        key: `deadline-hour:${reminder.id}:${reminder.due_at}`,
        title: "Deadline in an hour",
        body: `${reminder.title} is due ${formatTime(dueAt, timeZone)}.`,
        href: "/reminders",
      });
    }
  }

  if (preferences.notify_reading) {
    for (const session of sessions) {
      if (session.completed_at || session.started_at) continue;
      const scheduledAt = new Date(session.scheduled_at);
      const timeUntilSession = scheduledAt.getTime() - now.getTime();
      if (timeUntilSession < 0 || timeUntilSession > 30 * 60 * 1000) continue;
      alerts.push({
        key: `reading:${session.id}`,
        title: "Reading session soon",
        body: `Your planned session starts at ${formatTime(scheduledAt, timeZone)}.`,
        href: "/reading",
      });
    }
  }

  if (preferences.notify_class_minutes > 0) {
    for (const entry of timetable) {
      const start = nextClassStart(entry, now, timeZone);
      if (!start) continue;
      const timeUntilClass = start.getTime() - now.getTime();
      if (timeUntilClass > preferences.notify_class_minutes * 60 * 1000) continue;
      alerts.push({
        key: `class:${entry.id}:${start.toISOString()}`,
        title: `${entry.course_code} class soon`,
        body: `Your class starts at ${formatTime(start, timeZone)}.`,
        href: "/timetable",
      });
    }
  }

  return alerts;
}
