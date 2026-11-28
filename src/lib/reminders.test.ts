import { describe, expect, it } from "vitest";

import { bucketFor, nextOccurrence, SNOOZE_PRESETS } from "./reminders";

const now = new Date(2026, 10, 3, 12, 0, 0); // Tue 3 Nov 2026, noon local

const base = { due_at: "", completed_at: null, snoozed_until: null };

describe("bucketFor", () => {
  it("marks completed reminders as done even when overdue", () => {
    expect(
      bucketFor({ ...base, due_at: new Date(2026, 10, 1, 9).toISOString(), completed_at: now.toISOString() }, now),
    ).toBe("done");
  });

  it("marks future-snoozed reminders as snoozed even when overdue", () => {
    expect(
      bucketFor({
        ...base,
        due_at: new Date(2026, 10, 1, 9).toISOString(),
        snoozed_until: new Date(2026, 10, 4, 9).toISOString(),
      }, now),
    ).toBe("snoozed");
  });

  it("resurfaces reminders whose snooze has lapsed", () => {
    expect(
      bucketFor({
        ...base,
        due_at: new Date(2026, 10, 3, 15).toISOString(),
        snoozed_until: new Date(2026, 10, 3, 11).toISOString(),
      }, now),
    ).toBe("today");
  });

  it("marks past-due reminders as overdue", () => {
    expect(bucketFor({ ...base, due_at: new Date(2026, 10, 3, 9).toISOString() }, now)).toBe("overdue");
    expect(bucketFor({ ...base, due_at: new Date(2026, 10, 1, 9).toISOString() }, now)).toBe("overdue");
  });

  it("marks reminders due later today as today", () => {
    expect(bucketFor({ ...base, due_at: new Date(2026, 10, 3, 17).toISOString() }, now)).toBe("today");
  });

  it("marks reminders due after today as upcoming", () => {
    expect(bucketFor({ ...base, due_at: new Date(2026, 10, 5, 9).toISOString() }, now)).toBe("upcoming");
  });
});

describe("nextOccurrence", () => {
  it("advances a daily reminder to the next day when due has passed", () => {
    const next = nextOccurrence(new Date(2026, 10, 3, 9).toISOString(), "daily", now);
    expect(new Date(next).getDate()).toBe(4);
    expect(new Date(next).getHours()).toBe(9);
  });

  it("keeps a daily reminder later the same day when it is still ahead", () => {
    const due = new Date(2026, 10, 3, 18);
    expect(nextOccurrence(due.toISOString(), "daily", now)).toBe(due.toISOString());
  });

  it("advances a weekly reminder by whole weeks, keeping the time", () => {
    const next = new Date(nextOccurrence(new Date(2026, 9, 20, 10).toISOString(), "weekly", now));
    expect(next.getTime()).toBeGreaterThan(now.getTime());
    expect(next.getDay()).toBe(2); // still a Tuesday
    expect(next.getHours()).toBe(10);
  });

  it("leaves non-repeating reminders untouched", () => {
    const due = new Date(2026, 10, 1, 9).toISOString();
    expect(nextOccurrence(due, "none", now)).toBe(due);
  });
});

describe("snooze presets", () => {
  const preset = (id: "hour" | "evening" | "tomorrow") =>
    SNOOZE_PRESETS.find((p) => p.id === id)!.until(now);

  it("an hour from now is always in the future", () => {
    expect(preset("hour").getTime()).toBe(now.getTime() + 3_600_000);
  });

  it("this evening is 6pm today before 6pm", () => {
    const evening = preset("evening");
    expect(evening.getDate()).toBe(3);
    expect(evening.getHours()).toBe(18);
  });

  it("this evening rolls to tomorrow evening after 6pm", () => {
    const late = new Date(2026, 10, 3, 20, 0, 0);
    const evening = SNOOZE_PRESETS.find((p) => p.id === "evening")!.until(late);
    expect(evening.getDate()).toBe(4);
    expect(evening.getHours()).toBe(18);
  });

  it("tomorrow morning is 9am the next day", () => {
    const morning = preset("tomorrow");
    expect(morning.getDate()).toBe(4);
    expect(morning.getHours()).toBe(9);
  });
});
