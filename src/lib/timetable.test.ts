import { describe, expect, it } from "vitest";

import {
  findClashes,
  findOverlapOn,
  freeSlotsForDate,
  occurrencesOn,
  overlaps,
  timeToMinutes,
  weekDates,
  type TimetableEntry,
} from "./timetable";

function makeEntry(partial: Partial<TimetableEntry>): TimetableEntry {
  return {
    id: crypto.randomUUID(),
    user_id: "user-1",
    course_id: null,
    course_code: "CSC 201",
    title: null,
    kind: "class",
    venue: null,
    lecturer: null,
    day_of_week: 1,
    start_time: "10:00",
    end_time: "11:00",
    color: "#2f5d50",
    repeat: "weekly",
    one_off_date: null,
    created_at: "",
    updated_at: "",
    ...partial,
  };
}

describe("overlaps", () => {
  it("flags genuinely overlapping ranges", () => {
    expect(overlaps(600, 660, 630, 690)).toBe(true);
  });

  it("treats back-to-back ranges as no clash", () => {
    expect(overlaps(600, 660, 660, 720)).toBe(false);
  });

  it("treats disjoint ranges as no clash", () => {
    expect(overlaps(600, 660, 700, 760)).toBe(false);
  });
});

describe("occurrencesOn", () => {
  it("matches weekly entries by weekday and one-off entries by exact date", () => {
    const weekly = makeEntry({ day_of_week: 3 }); // Wednesday
    const oneOff = makeEntry({ repeat: "once", day_of_week: 3, one_off_date: "2026-11-04" });
    const otherDay = makeEntry({ day_of_week: 4 });
    const hits = occurrencesOn([weekly, oneOff, otherDay], "2026-11-04"); // a Wednesday
    expect(hits).toHaveLength(2);
    expect(hits.map((e) => e.id).sort()).toEqual([weekly.id, oneOff.id].sort());
  });
});

describe("findClashes", () => {
  it("flags both entries of an overlapping pair", () => {
    const a = makeEntry({ start_time: "10:00", end_time: "12:00" });
    const b = makeEntry({ start_time: "11:00", end_time: "13:00", course_code: "MTH 201" });
    const clashes = findClashes([a, b], ["2026-11-02"]); // a Monday, day_of_week 1
    expect(clashes.has(a.id)).toBe(true);
    expect(clashes.has(b.id)).toBe(true);
  });

  it("does not flag back-to-back classes", () => {
    const a = makeEntry({ start_time: "10:00", end_time: "11:00" });
    const b = makeEntry({ start_time: "11:00", end_time: "12:00", course_code: "MTH 201" });
    expect(findClashes([a, b], ["2026-11-02"]).size).toBe(0);
  });
});

describe("findOverlapOn", () => {
  it("returns the entry a proposed range would collide with", () => {
    const existing = makeEntry({ start_time: "10:00", end_time: "12:00" });
    const hit = findOverlapOn([existing], "2026-11-02", timeToMinutes("11:30"), timeToMinutes("12:30"));
    expect(hit?.id).toBe(existing.id);
  });

  it("returns null when the slot is clear", () => {
    const existing = makeEntry({ start_time: "10:00", end_time: "12:00" });
    expect(findOverlapOn([existing], "2026-11-02", timeToMinutes("12:00"), timeToMinutes("13:00"))).toBeNull();
  });
});

describe("freeSlotsForDate", () => {
  it("returns the gaps around a single class", () => {
    const cls = makeEntry({ start_time: "10:00", end_time: "11:00" });
    const slots = freeSlotsForDate([cls], "2026-11-02", timeToMinutes("08:00"), timeToMinutes("20:00"));
    expect(slots).toEqual([
      { start: 480, end: 600 },
      { start: 660, end: 1200 },
    ]);
  });

  it("hides gaps shorter than the minimum", () => {
    const morning = makeEntry({ start_time: "08:00", end_time: "10:00" });
    const midday = makeEntry({ start_time: "10:30", end_time: "20:00", course_code: "LAB" });
    // Only a 30-minute gap between them — under the 45-minute threshold.
    expect(freeSlotsForDate([morning, midday], "2026-11-02", 480, 1200)).toEqual([]);
  });

  it("keeps suggestions inside the configured hours when a class starts after them", () => {
    const evening = makeEntry({ start_time: "21:00", end_time: "22:00" });
    expect(freeSlotsForDate([evening], "2026-11-02", 480, 1200)).toEqual([
      { start: 480, end: 1200 },
    ]);
  });

  it("clips classes that begin before the configured hours", () => {
    const early = makeEntry({ start_time: "07:00", end_time: "09:00" });
    expect(freeSlotsForDate([early], "2026-11-02", 480, 1200)).toEqual([
      { start: 540, end: 1200 },
    ]);
  });
});

describe("weekDates", () => {
  it("returns seven consecutive days starting on a Monday", () => {
    const dates = weekDates(0);
    expect(dates).toHaveLength(7);
    expect(new Date(`${dates[0]}T00:00:00`).getDay()).toBe(1);
    const first = new Date(`${dates[0]}T00:00:00`).getTime();
    const last = new Date(`${dates[6]}T00:00:00`).getTime();
    expect(last - first).toBe(6 * 86_400_000);
  });
});
