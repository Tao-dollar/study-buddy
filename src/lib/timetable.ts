import type { Tables } from "@/integrations/supabase/types";

export type TimetableEntry = Tables<"timetable_entries">;

/** Monday-first order; day_of_week uses the JS convention (0 = Sunday). */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export const DAY_NAMES: Record<number, string> = {
  0: "Sunday",
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
};

export const DAY_NAMES_SHORT: Record<number, string> = {
  0: "Sun",
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
};

export const KIND_LABELS: Record<string, string> = {
  class: "Class",
  lab: "Lab",
  tutorial: "Tutorial",
  study: "Study block",
};

/** Colours students can tag a course with — drawn from the calm sage family. */
export const ENTRY_COLORS = [
  "#2f5d50",
  "#8fb9a8",
  "#f2b880",
  "#c9835a",
  "#6f8fa3",
  "#9c7b8f",
];

export function isoDate(d: Date): string {
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function todayIso(): string {
  return isoDate(new Date());
}

/** ISO dates (yyyy-mm-dd) for the Monday-start week containing today, shifted by `offset` weeks. */
export function weekDates(offset = 0): string[] {
  const now = new Date();
  const monday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - ((now.getDay() + 6) % 7) + offset * 7,
  );
  return Array.from({ length: 7 }, (_, i) =>
    isoDate(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)),
  );
}

/** "08:30" or "08:30:00" → minutes since midnight. */
export function timeToMinutes(value: string): number {
  const [h, m] = value.split(":");
  return Number(h) * 60 + Number(m ?? 0);
}

/** Minutes since midnight → "HH:MM". */
export function minutesToTime(minutes: number): string {
  const h = `${Math.floor(minutes / 60)}`.padStart(2, "0");
  const m = `${minutes % 60}`.padStart(2, "0");
  return `${h}:${m}`;
}

/** Minutes since midnight → locale time like "9:30 AM". */
export function prettyTime(minutes: number): string {
  const d = new Date();
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** True when two [start, end) minute ranges overlap; touching ends do not clash. */
export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/** Entries occurring on a concrete date: weekly ones by weekday, one-off ones by exact date. */
export function occurrencesOn(entries: TimetableEntry[], date: string): TimetableEntry[] {
  const weekday = new Date(`${date}T00:00:00`).getDay();
  return entries.filter((e) =>
    e.repeat === "weekly" ? e.day_of_week === weekday : e.one_off_date === date,
  );
}

/** Ids of entries that overlap another entry on at least one of the given dates. */
export function findClashes(entries: TimetableEntry[], dates: string[]): Set<string> {
  const clashing = new Set<string>();
  for (const date of dates) {
    const dayEntries = occurrencesOn(entries, date);
    for (let i = 0; i < dayEntries.length; i++) {
      for (let j = i + 1; j < dayEntries.length; j++) {
        const a = dayEntries[i]!;
        const b = dayEntries[j]!;
        if (
          overlaps(
            timeToMinutes(a.start_time),
            timeToMinutes(a.end_time),
            timeToMinutes(b.start_time),
            timeToMinutes(b.end_time),
          )
        ) {
          clashing.add(a.id);
          clashing.add(b.id);
        }
      }
    }
  }
  return clashing;
}

/** The first entry on `date` that a proposed [start, end) range would overlap, if any. */
export function findOverlapOn(
  entries: TimetableEntry[],
  date: string,
  startMinutes: number,
  endMinutes: number,
): TimetableEntry | null {
  for (const other of occurrencesOn(entries, date)) {
    if (
      overlaps(startMinutes, endMinutes, timeToMinutes(other.start_time), timeToMinutes(other.end_time))
    ) {
      return other;
    }
  }
  return null;
}

export type FreeSlot = { start: number; end: number };

/** Gaps of at least `minGap` minutes between the day's entries, within [dayStart, dayEnd]. */
export function freeSlotsForDate(
  entries: TimetableEntry[],
  date: string,
  dayStart: number,
  dayEnd: number,
  minGap = 45,
): FreeSlot[] {
  const busy = occurrencesOn(entries, date)
    .map((e) => ({ start: timeToMinutes(e.start_time), end: timeToMinutes(e.end_time) }))
    .sort((a, b) => a.start - b.start);

  const slots: FreeSlot[] = [];
  let cursor = dayStart;
  for (const block of busy) {
    if (block.end <= dayStart) continue;
    if (block.start >= dayEnd) break;

    const start = Math.max(block.start, dayStart);
    const end = Math.min(block.end, dayEnd);
    if (start - cursor >= minGap) slots.push({ start: cursor, end: start });
    cursor = Math.max(cursor, end);
  }
  if (dayEnd - cursor >= minGap) slots.push({ start: cursor, end: dayEnd });
  return slots;
}

/** Short human label for an entry, e.g. "CSC 201 — Data Structures". */
export function entryLabel(entry: Pick<TimetableEntry, "course_code" | "title">): string {
  return entry.title ? `${entry.course_code} — ${entry.title}` : entry.course_code;
}
