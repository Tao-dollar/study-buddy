import { describe, expect, it } from "vitest";

import { collectStudyAlerts } from "@/lib/study-notifications";

const preferences = {
  notify_class_minutes: 30,
  notify_deadline_day: true,
  notify_deadline_hour: true,
  notify_reading: true,
};

describe("study notifications", () => {
  it("creates deadline, reading, and class alerts inside their configured windows", () => {
    const now = new Date(2026, 10, 26, 10, 0);
    const alerts = collectStudyAlerts({
      now,
      preferences,
      reminders: [
        {
          id: "deadline-1",
          title: "Essay",
          due_at: new Date(now.getTime() + 30 * 60 * 1000).toISOString(),
          completed_at: null,
          snoozed_until: null,
        },
      ],
      sessions: [
        {
          id: "session-1",
          scheduled_at: new Date(now.getTime() + 15 * 60 * 1000).toISOString(),
          completed_at: null,
          started_at: null,
        },
      ],
      timetable: [
        {
          id: "class-1",
          course_code: "BIO 201",
          day_of_week: now.getDay(),
          start_time: "10:20:00",
          repeat: "weekly",
          one_off_date: null,
        },
      ],
    });

    expect(alerts.map((alert) => alert.key)).toEqual(
      expect.arrayContaining([
        "deadline-day:deadline-1:" + new Date(now.getTime() + 30 * 60 * 1000).toISOString(),
        "deadline-hour:deadline-1:" + new Date(now.getTime() + 30 * 60 * 1000).toISOString(),
        "reading:session-1",
        expect.stringMatching(/^class:class-1:/),
      ]),
    );
  });

  it("does not alert for completed, snoozed, started, overdue, or disabled items", () => {
    const now = new Date(2026, 10, 26, 10, 0);
    const alerts = collectStudyAlerts({
      now,
      preferences: {
        notify_class_minutes: 0,
        notify_deadline_day: false,
        notify_deadline_hour: false,
        notify_reading: false,
      },
      reminders: [
        {
          id: "completed",
          title: "Done",
          due_at: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
          completed_at: now.toISOString(),
          snoozed_until: null,
        },
        {
          id: "snoozed",
          title: "Later",
          due_at: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
          completed_at: null,
          snoozed_until: new Date(now.getTime() + 20 * 60 * 1000).toISOString(),
        },
        {
          id: "overdue",
          title: "Past",
          due_at: new Date(now.getTime() - 10 * 60 * 1000).toISOString(),
          completed_at: null,
          snoozed_until: null,
        },
      ],
      sessions: [
        {
          id: "started",
          scheduled_at: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
          completed_at: null,
          started_at: now.toISOString(),
        },
      ],
      timetable: [
        {
          id: "class-1",
          course_code: "BIO 201",
          day_of_week: now.getDay(),
          start_time: "10:20:00",
          repeat: "weekly",
          one_off_date: null,
        },
      ],
    });

    expect(alerts).toEqual([]);
  });

  it("calculates class alerts in the selected timezone", () => {
    const now = new Date("2026-11-26T08:00:00.000Z");
    const alerts = collectStudyAlerts({
      now,
      timeZone: "Africa/Lagos",
      preferences,
      reminders: [],
      sessions: [],
      timetable: [
        {
          id: "lagos-class",
          course_code: "BIO 201",
          day_of_week: 4,
          start_time: "09:20:00",
          repeat: "weekly",
          one_off_date: null,
        },
      ],
    });

    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.key).toMatch(/^class:lagos-class:/);
    expect(alerts[0]?.body).toContain("9:20");
  });
});
