import { describe, expect, it } from "vitest";
import {
  buildMotivation,
  computeGoalProgress,
  computeMilestones,
  computeStreakDays,
  computeWeeklyDelta,
  daysBetween,
  type MotivationPoint,
} from "@/modules/portal/motivation";

const TODAY = "2026-12-04";

function point(dateOnly: string, weightKg: number | null = 80): MotivationPoint {
  return { dateOnly, weightKg };
}

describe("streak calculation", () => {
  it("counts consecutive reported days including today", () => {
    const points = [point("2026-12-04"), point("2026-12-03"), point("2026-12-02")];
    expect(computeStreakDays(points, TODAY)).toBe(3);
  });

  it("keeps yesterday's run alive before today's report", () => {
    const points = [point("2026-12-03"), point("2026-12-02")];
    expect(computeStreakDays(points, TODAY)).toBe(2);
  });

  it("resets after a missed whole day", () => {
    const points = [
      point("2026-12-04"),
      point("2026-12-03"),
      point("2026-12-01"),
      point("2026-11-30"),
    ];
    expect(computeStreakDays(points, TODAY)).toBe(2);
  });

  it("returns zero when neither today nor yesterday has a report", () => {
    expect(computeStreakDays([point("2026-12-02")], TODAY)).toBe(0);
    expect(computeStreakDays([], TODAY)).toBe(0);
  });

  it("counts a day once even with multiple rows", () => {
    const points = [
      point("2026-12-04", 80),
      point("2026-12-04", 79.8),
      point("2026-12-03"),
    ];
    expect(computeStreakDays(points, TODAY)).toBe(2);
  });
});

describe("weekly delta", () => {
  it("compares the latest weight this week with the latest weight last week", () => {
    const points = [
      point("2026-12-04", 79),
      point("2026-12-01", 80),
      point("2026-11-26", 82),
      point("2026-11-23", 83),
    ];
    const weekly = computeWeeklyDelta(points, TODAY);
    expect(weekly.thisWeekWeightKg).toBe(79);
    expect(weekly.lastWeekWeightKg).toBe(82);
    expect(weekly.deltaKg).toBe(-3);
  });

  it("uses the inclusive 7-day boundaries", () => {
    const points = [
      point("2026-11-28", 81), // offset 6: this week
      point("2026-11-27", 84), // offset 7: last week
    ];
    expect(computeWeeklyDelta(points, TODAY).deltaKg).toBe(-3);
  });

  it("returns null with no data", () => {
    expect(computeWeeklyDelta([], TODAY)).toEqual({
      thisWeekWeightKg: null,
      lastWeekWeightKg: null,
      deltaKg: null,
    });
  });

  it("returns null when only one side has a weight", () => {
    const onlyThisWeek = computeWeeklyDelta([point("2026-12-04", 79)], TODAY);
    expect(onlyThisWeek.deltaKg).toBeNull();
    expect(onlyThisWeek.thisWeekWeightKg).toBe(79);
    expect(onlyThisWeek.lastWeekWeightKg).toBeNull();

    const onlyLastWeek = computeWeeklyDelta([point("2026-11-27", 84)], TODAY);
    expect(onlyLastWeek.deltaKg).toBeNull();
    expect(onlyLastWeek.thisWeekWeightKg).toBeNull();
    expect(onlyLastWeek.lastWeekWeightKg).toBe(84);
  });

  it("ignores rows without a weight and rows older than 13 days", () => {
    const points = [
      point("2026-12-04", null),
      point("2026-11-21", 90),
      point("2026-11-20", 95),
    ];
    expect(computeWeeklyDelta(points, TODAY).deltaKg).toBeNull();
  });
});

describe("goal progress", () => {
  it("clamps a loss halfway to the goal at 50 percent", () => {
    const goal = computeGoalProgress({
      startWeightKg: 80,
      currentWeightKg: 75,
      goalWeightKg: 70,
    });
    expect(goal.percent).toBe(50);
    expect(goal.toGoalKg).toBe(5);
    expect(goal.reached).toBe(false);
  });

  it("clamps a gain to 0 and a passed goal to 100", () => {
    expect(
      computeGoalProgress({
        startWeightKg: 80,
        currentWeightKg: 85,
        goalWeightKg: 70,
      }).percent,
    ).toBe(0);
    const passed = computeGoalProgress({
      startWeightKg: 80,
      currentWeightKg: 65,
      goalWeightKg: 70,
    });
    expect(passed.percent).toBe(100);
    expect(passed.toGoalKg).toBe(0);
    expect(passed.reached).toBe(true);
  });

  it("returns 0 percent when there is no goal", () => {
    const goal = computeGoalProgress({
      startWeightKg: 80,
      currentWeightKg: 75,
      goalWeightKg: null,
    });
    expect(goal.percent).toBe(0);
    expect(goal.toGoalKg).toBeNull();
  });

  it("treats a met non-loss goal as complete and never exceeds 100", () => {
    const met = computeGoalProgress({
      startWeightKg: 70,
      currentWeightKg: 72,
      goalWeightKg: 75,
    });
    expect(met.percent).toBe(100);
    expect(met.reached).toBe(true);

    const unmet = computeGoalProgress({
      startWeightKg: 70,
      currentWeightKg: 80,
      goalWeightKg: 75,
    });
    expect(unmet.percent).toBe(0);
  });
});

describe("milestone thresholds", () => {
  it("earns weight badges at exact thresholds and reports the next target", () => {
    const milestones = computeMilestones({
      reportCount: 5,
      startWeightKg: 80,
      currentWeightKg: 78,
      streakDays: 6,
    });
    const byKey = Object.fromEntries(milestones.map((m) => [m.key, m]));
    expect(byKey.first_report.earned).toBe(true);
    expect(byKey.loss_2.earned).toBe(true);
    expect(byKey.loss_5.earned).toBe(false);
    expect(byKey.loss_5.remainingLabel).toBe("3 kg to -5 kg");
    expect(byKey.loss_10.earned).toBe(false);
    expect(byKey.streak_7.earned).toBe(false);
    expect(byKey.streak_7.remainingLabel).toBe("1 more day to 7-day streak");
    expect(byKey.streak_30.earned).toBe(false);
  });

  it("earns 7-day and 30-day streaks at the boundary", () => {
    const seven = computeMilestones({
      reportCount: 7,
      startWeightKg: 80,
      currentWeightKg: 75,
      streakDays: 7,
    });
    expect(seven.find((m) => m.key === "streak_7")?.earned).toBe(true);
    expect(seven.find((m) => m.key === "streak_30")?.earned).toBe(false);

    const thirty = computeMilestones({
      reportCount: 30,
      startWeightKg: 80,
      currentWeightKg: 69,
      streakDays: 30,
    });
    expect(thirty.find((m) => m.key === "streak_30")?.earned).toBe(true);
    expect(thirty.find((m) => m.key === "loss_10")?.earned).toBe(true);
  });

  it("shows honest starting targets with no data", () => {
    const milestones = computeMilestones({
      reportCount: 0,
      startWeightKg: null,
      currentWeightKg: null,
      streakDays: 0,
    });
    expect(milestones.find((m) => m.key === "first_report")?.earned).toBe(false);
    expect(milestones.find((m) => m.key === "loss_2")?.remainingLabel).toBe(
      "2 kg to -2 kg",
    );
    expect(milestones.find((m) => m.key === "streak_7")?.remainingLabel).toBe(
      "7 more days to 7-day streak",
    );
  });
});

describe("buildMotivation", () => {
  it("combines start, current, streak, weekly delta, goal and badges", () => {
    const motivation = buildMotivation(
      [
        point("2026-11-23", 83),
        point("2026-11-27", 82),
        point("2026-12-01", 80),
        point("2026-12-03", 79.5),
        point("2026-12-04", 79),
      ],
      { todayDateOnly: TODAY, goalWeightKg: 70 },
    );
    expect(motivation.streakDays).toBe(2);
    expect(motivation.startWeightKg).toBe(83);
    expect(motivation.currentWeightKg).toBe(79);
    expect(motivation.weekly.deltaKg).toBe(-3);
    expect(motivation.goal.percent).toBe(31);
    expect(motivation.nextMilestone?.key).toBe("loss_5");
  });
});

describe("daysBetween", () => {
  it("returns whole days independent of time zones", () => {
    expect(daysBetween("2026-11-27", "2026-12-04")).toBe(7);
    expect(daysBetween("2026-12-04", "2026-11-27")).toBe(-7);
  });
});
