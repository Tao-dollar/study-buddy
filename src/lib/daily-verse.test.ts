import { describe, expect, it } from "vitest";

import { dailyVerseFor } from "@/lib/daily-verse";

describe("daily verse selection", () => {
  it("returns the same verse for the same local calendar day", () => {
    expect(dailyVerseFor(new Date(2026, 0, 12))).toEqual(
      dailyVerseFor(new Date(2026, 0, 12, 23, 59)),
    );
  });

  it("changes the verse on the following day", () => {
    expect(dailyVerseFor(new Date(2026, 0, 12))).not.toEqual(dailyVerseFor(new Date(2026, 0, 13)));
  });
});
