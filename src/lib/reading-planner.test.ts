import { describe, expect, it } from "vitest";

import {
  elapsedMinutes,
  progressPercent,
  scheduleGoalSessions,
  startOfWeek,
} from "@/lib/reading-planner";

describe("reading planner scheduling", () => {
  it("creates the requested weekly sessions on selected days and at the chosen time", () => {
    const sessions = scheduleGoalSessions({
      goalId: "goal-1",
      userId: "student-1",
      minutesPerSession: 45,
      sessionsPerWeek: 3,
      preferredDays: [1, 3, 5],
      preferredTime: "16:30",
      from: new Date("2026-11-16T08:00:00"),
    });

    expect(sessions).toHaveLength(3);
    expect(sessions.map((session) => new Date(session.scheduled_at).getDay())).toEqual([1, 3, 5]);
    expect(sessions.map((session) => new Date(session.scheduled_at).getHours())).toEqual([
      16, 16, 16,
    ]);
    expect(
      sessions.every((session) => session.goal_id === "goal-1" && session.user_id === "student-1"),
    ).toBe(true);
  });

  it("keeps extra sessions on the selected days in the same week", () => {
    const sessions = scheduleGoalSessions({
      goalId: "goal-1",
      userId: "student-1",
      minutesPerSession: 45,
      sessionsPerWeek: 5,
      preferredDays: [1, 3],
      preferredTime: "16:30",
      from: new Date("2026-11-16T08:00:00"),
    });

    expect(sessions).toHaveLength(5);
    expect(
      sessions.every((session) => startOfWeek(new Date(session.scheduled_at)).getTime() ===
        startOfWeek(new Date("2026-11-16T08:00:00")).getTime()),
    ).toBe(true);
    expect(sessions.map((session) => new Date(session.scheduled_at).getDay()).sort()).toEqual([
      1, 1, 1, 3, 3,
    ]);
  });

  it("starts weeks on Monday and caps visible progress at the target", () => {
    expect(startOfWeek(new Date("2026-11-18T15:45:00"))).toEqual(new Date(2026, 10, 16));
    expect(progressPercent(2, 4)).toBe(50);
    expect(progressPercent(6, 4)).toBe(100);
    expect(progressPercent(1, 0)).toBe(0);
  });

  it("records at least one minute and rejects invalid clock-out times", () => {
    expect(elapsedMinutes("2026-11-26T10:00:00.000Z", new Date("2026-11-26T10:00:30.000Z"))).toBe(
      1,
    );
    expect(elapsedMinutes("2026-11-26T10:00:00.000Z", new Date("2026-11-26T10:12:00.000Z"))).toBe(
      12,
    );
    expect(() => elapsedMinutes("not-a-date", new Date())).toThrow(RangeError);
  });
});
