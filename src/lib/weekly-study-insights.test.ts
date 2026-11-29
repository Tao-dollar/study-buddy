import { describe, expect, it } from "vitest";

import { weeklyStudyInsights } from "@/lib/weekly-study-insights";

describe("weekly study insights", () => {
  it("totals completed sessions and minutes for the current Monday-to-Sunday week", () => {
    const insights = weeklyStudyInsights(
      [
        { completed_at: "2026-11-23T10:00:00", minutes_done: 25 },
        { completed_at: "2026-11-24T11:00:00", minutes_done: 40 },
        { completed_at: "2026-11-24T14:00:00", minutes_done: 20 },
        { completed_at: "2026-11-22T13:00:00", minutes_done: 90 },
        { completed_at: null, minutes_done: 60 },
      ],
      [{ sessions_per_week: 2 }, { sessions_per_week: 3 }],
      new Date(2026, 10, 25, 12),
    );

    expect(insights.completedSessions).toBe(3);
    expect(insights.totalMinutes).toBe(85);
    expect(insights.weeklyTarget).toBe(5);
    expect(insights.progress).toBe(60);
    expect(insights.days.map((day) => day.sessions)).toEqual([1, 2, 0, 0, 0, 0, 0]);
    expect(insights.days.map((day) => day.minutes)).toEqual([25, 60, 0, 0, 0, 0, 0]);
  });

  it("handles empty goals and caps progress when more sessions are completed than planned", () => {
    const noGoals = weeklyStudyInsights([], [], new Date(2026, 10, 25));
    expect(noGoals.weeklyTarget).toBe(0);
    expect(noGoals.progress).toBe(0);

    const overTarget = weeklyStudyInsights(
      [
        { completed_at: "2026-11-23T10:00:00", minutes_done: 30 },
        { completed_at: "2026-11-24T10:00:00", minutes_done: 30 },
      ],
      [{ sessions_per_week: 1 }],
      new Date(2026, 10, 25),
    );
    expect(overTarget.progress).toBe(100);
  });

  it("ignores invalid and negative session durations without counting outside-week sessions", () => {
    const insights = weeklyStudyInsights(
      [
        { completed_at: "not-a-date", minutes_done: 90 },
        { completed_at: "2026-11-22T23:00:00", minutes_done: 20 },
        { completed_at: "2026-11-25T10:00:00", minutes_done: -10 },
        { completed_at: "2026-11-25T11:00:00", minutes_done: null },
      ],
      [{ sessions_per_week: 2 }],
      new Date(2026, 10, 25),
    );

    expect(insights.completedSessions).toBe(2);
    expect(insights.totalMinutes).toBe(0);
    expect(insights.days[2]).toMatchObject({ sessions: 2, minutes: 0 });
  });
});
