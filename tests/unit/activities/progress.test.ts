import { describe, expect, it } from "vitest";
import {
  completionPercent,
  dailySeries,
  dateOnlyOf,
  summariseActivities,
  summariseDay,
  trailingDates,
  type ActivityDayRow,
} from "@/modules/activities/progress";

function row(
  dateOnly: string,
  status: "PLANNED" | "COMPLETED" | "SKIPPED",
  minutes = 10,
  activityKey = "walk-easy-15",
): ActivityDayRow {
  return {
    activityKey,
    activityDate: new Date(`${dateOnly}T00:00:00.000Z`),
    status,
    minutes,
  };
}

describe("activity day windows", () => {
  it("returns inclusive trailing dates, oldest first", () => {
    expect(trailingDates("2026-12-04", 3)).toEqual([
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
    ]);
  });

  it("crosses month boundaries", () => {
    expect(trailingDates("2026-03-01", 2)).toEqual(["2026-02-28", "2026-03-01"]);
  });

  it("maps a stored UTC-midnight instant back to its calendar date", () => {
    expect(dateOnlyOf(new Date("2026-12-04T00:00:00.000Z"))).toBe("2026-12-04");
  });
});

describe("daily completion", () => {
  const rows = [
    row("2026-12-04", "COMPLETED", 15, "walk-easy-15"),
    row("2026-12-04", "PLANNED", 10, "stretch-neck-shoulders"),
    row("2026-12-04", "SKIPPED", 5, "mob-shoulder-circles"),
    row("2026-12-03", "COMPLETED", 20, "walk-park-25"),
  ];

  it("counts completed, planned and skipped separately", () => {
    const day = summariseDay(rows, "2026-12-04");
    expect(day).toMatchObject({
      completed: 1,
      planned: 1,
      skipped: 1,
      completedMinutes: 15,
    });
  });

  it("percentages ignore skipped activities", () => {
    expect(summariseDay(rows, "2026-12-04").percent).toBe(50);
  });

  it("never divides by zero", () => {
    expect(summariseDay([], "2026-12-04").percent).toBe(0);
    expect(completionPercent(0, 0)).toBe(0);
    expect(completionPercent(2, 3)).toBe(67);
  });

  it("today with nothing planned is empty, not a failure", () => {
    const summary = summariseActivities(rows, "2026-12-04");
    expect(summary.today.planned).toBe(1);
    expect(summary.hasPendingToday).toBe(true);
  });
});

describe("weekly and monthly consistency", () => {
  it("counts completed activities and distinct active days per window", () => {
    const yesterday = "2026-12-03";
    const rows = [
      row("2026-12-04", "COMPLETED"),
      row("2026-12-03", "COMPLETED"),
      row("2026-12-03", "COMPLETED", 12, "home-light-housework"),
      row("2026-12-04", "PLANNED", 5, "mob-neck-mobility"),
      row("2026-11-20", "COMPLETED"),
    ];
    const summary = summariseActivities(rows, "2026-12-04");
    expect(summary.weekCompleted).toBe(3);
    expect(summary.weekActiveDays).toBe(2);
    expect(summary.monthCompleted).toBe(4);
    expect(summary.monthActiveDays).toBe(3);
    expect(dateOnlyOf(rows[1]!.activityDate)).toBe(yesterday);
  });

  it("excludes rows outside the 30-day window", () => {
    const rows = [row("2026-10-01", "COMPLETED")];
    const summary = summariseActivities(rows, "2026-12-04");
    expect(summary.monthCompleted).toBe(0);
    expect(summary.weekCompleted).toBe(0);
  });

  it("builds a 14-day strip with one entry per day", () => {
    const series = dailySeries([row("2026-12-04", "COMPLETED")], "2026-12-04");
    expect(series).toHaveLength(14);
    expect(series[13]!.dateOnly).toBe("2026-12-04");
    expect(series[13]!.completed).toBe(1);
  });
});
