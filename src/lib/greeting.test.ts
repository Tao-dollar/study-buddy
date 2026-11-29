import { describe, expect, it } from "vitest";

import { readingStreak } from "./greeting";

describe("readingStreak", () => {
  it("counts completed days in UTC and includes yesterday's active streak", () => {
    expect(
      readingStreak(
        ["2025-02-02T22:00:00Z", "2025-02-02T23:30:00-05:00"],
        new Date("2025-02-04T12:00:00Z"),
      ),
    ).toBe(2);
  });

  it("returns zero when no completed session falls today or yesterday", () => {
    expect(readingStreak(["2025-02-01T22:00:00Z"], new Date("2025-02-04T12:00:00Z"))).toBe(0);
  });
});
