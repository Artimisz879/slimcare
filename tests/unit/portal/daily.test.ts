import { describe, expect, it } from "vitest";
import {
  classifyQuietStreak,
  dayBoundsUtc,
  isSameUtcDay,
  planDailyMerge,
} from "@/modules/portal/daily";

describe("quiet streak classification", () => {
  it("classifies today, 3-day quiet and 14-day long gaps", () => {
    expect(classifyQuietStreak(0)).toBe("reported_today");
    expect(classifyQuietStreak(3)).toBe("quiet_3d");
    expect(classifyQuietStreak(13)).toBe("quiet_3d");
    expect(classifyQuietStreak(14)).toBe("long_gap_14d");
    expect(classifyQuietStreak(40)).toBe("long_gap_14d");
  });

  it("treats never-reported as a long gap and 1-2 days as recent", () => {
    expect(classifyQuietStreak(null)).toBe("long_gap_14d");
    expect(classifyQuietStreak(1)).toBe("recent");
    expect(classifyQuietStreak(2)).toBe("recent");
  });
});

describe("one-per-day merge plan", () => {
  const day = dayBoundsUtc("2026-12-05").start;

  it("updates an existing row on the same UTC calendar day", () => {
    const plan = planDailyMerge(
      {
        id: "row-1",
        measuredAt: new Date("2026-12-05T00:00:00.000Z"),
      },
      day,
    );
    expect(plan).toEqual({ action: "update", rowId: "row-1" });
  });

  it("creates when the existing row belongs to another day or is absent", () => {
    expect(
      planDailyMerge(
        {
          id: "row-1",
          measuredAt: new Date("2026-12-04T00:00:00.000Z"),
        },
        day,
      ),
    ).toEqual({ action: "create", rowId: null });
    expect(planDailyMerge(null, day)).toEqual({
      action: "create",
      rowId: null,
    });
  });

  it("compares the UTC date, not the time of day", () => {
    expect(
      isSameUtcDay(
        new Date("2026-12-05T00:00:00.000Z"),
        new Date("2026-12-05T23:59:59.000Z"),
      ),
    ).toBe(true);
    expect(
      isSameUtcDay(
        new Date("2026-12-05T23:59:59.000Z"),
        new Date("2026-12-06T00:00:00.000Z"),
      ),
    ).toBe(false);
  });
});
