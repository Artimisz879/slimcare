/**
 * Pure motivation helpers for the patient portal.
 *
 * Everything here is descriptive arithmetic over the patient's own progress
 * rows. There is no diagnosis, no target advice and no inference beyond the
 * numbers the patient or clinic actually recorded. Keeping it side-effect free
 * makes every rule unit-testable without a database.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export interface MotivationPoint {
  /** Clinic-local calendar day, formatted YYYY-MM-DD. */
  dateOnly: string;
  weightKg: number | null;
}

export interface WeeklyDelta {
  /** This week's latest weight minus last week's latest weight. */
  deltaKg: number | null;
  thisWeekWeightKg: number | null;
  lastWeekWeightKg: number | null;
}

export interface GoalProgress {
  startWeightKg: number | null;
  currentWeightKg: number | null;
  goalWeightKg: number | null;
  /** 0–100, clamped. 0 when there is not enough data to draw the journey. */
  percent: number;
  /** Whole tenths of a kg still above the goal; 0 when reached or below. */
  toGoalKg: number | null;
  reached: boolean;
}

export type MilestoneKey =
  | "first_report"
  | "loss_2"
  | "loss_5"
  | "loss_10"
  | "streak_7"
  | "streak_30";

export interface Milestone {
  key: MilestoneKey;
  label: string;
  earned: boolean;
  /** What remains for this badge, e.g. "2.3 kg to -5 kg". */
  remainingLabel: string;
}

export interface PortalMotivation {
  streakDays: number;
  reportCount: number;
  startWeightKg: number | null;
  currentWeightKg: number | null;
  weekly: WeeklyDelta;
  goal: GoalProgress;
  milestones: Milestone[];
  nextMilestone: Milestone | null;
}

function startOfUtcDay(dateOnly: string): number {
  return new Date(`${dateOnly}T00:00:00.000Z`).getTime();
}

/** Whole calendar days from `fromDateOnly` to `toDateOnly` (can be negative). */
export function daysBetween(fromDateOnly: string, toDateOnly: string): number {
  return Math.round(
    (startOfUtcDay(toDateOnly) - startOfUtcDay(fromDateOnly)) / DAY_MS,
  );
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Consecutive reported days.
 *
 * A day only counts once even if it has both a clinic row and a patient row.
 * The streak stays alive until the current day is over: if today has no report
 * yet, a run ending yesterday is still shown. A missed whole day breaks it.
 */
export function computeStreakDays(
  points: readonly MotivationPoint[],
  todayDateOnly: string,
): number {
  const reported = new Set(points.map((point) => point.dateOnly));
  const todayOffset = reported.has(todayDateOnly) ? 0 : 1;
  if (!reported.has(dateOnlyOffset(todayDateOnly, -todayOffset))) {
    return 0;
  }

  let streak = 0;
  for (let offset = todayOffset; ; offset += 1) {
    const day = dateOnlyOffset(todayDateOnly, -offset);
    if (!reported.has(day)) {
      break;
    }
    streak += 1;
  }
  return streak;
}

function dateOnlyOffset(dateOnly: string, days: number): string {
  const date = new Date(startOfUtcDay(dateOnly) + days * DAY_MS);
  return date.toISOString().slice(0, 10);
}

/** Latest weight in a day-offset window [minOffset, maxOffset] from today. */
function latestWeightInWindow(
  points: readonly MotivationPoint[],
  todayDateOnly: string,
  minOffset: number,
  maxOffset: number,
): number | null {
  let best: { offset: number; weightKg: number } | null = null;
  for (const point of points) {
    if (point.weightKg === null) {
      continue;
    }
    const offset = daysBetween(point.dateOnly, todayDateOnly);
    if (offset < minOffset || offset > maxOffset) {
      continue;
    }
    if (!best || offset < best.offset) {
      best = { offset, weightKg: point.weightKg };
    }
  }
  return best ? best.weightKg : null;
}

/**
 * Honest week-over-week delta: latest weight in the last 7 days minus latest
 * weight in the 7 days before that. Returns null unless both sides exist.
 */
export function computeWeeklyDelta(
  points: readonly MotivationPoint[],
  todayDateOnly: string,
): WeeklyDelta {
  const thisWeekWeightKg = latestWeightInWindow(points, todayDateOnly, 0, 6);
  const lastWeekWeightKg = latestWeightInWindow(points, todayDateOnly, 7, 13);
  return {
    thisWeekWeightKg,
    lastWeekWeightKg,
    deltaKg:
      thisWeekWeightKg !== null && lastWeekWeightKg !== null
        ? round2(thisWeekWeightKg - lastWeekWeightKg)
        : null,
  };
}

/** First and latest recorded weights, using only rows that have a weight. */
export function firstAndLatestWeight(
  points: readonly MotivationPoint[],
): { startWeightKg: number | null; currentWeightKg: number | null } {
  const sorted = [...points].sort((a, b) =>
    a.dateOnly.localeCompare(b.dateOnly),
  );
  const withWeight = sorted.filter(
    (point): point is MotivationPoint & { weightKg: number } =>
      point.weightKg !== null,
  );
  return {
    startWeightKg: withWeight[0]?.weightKg ?? null,
    currentWeightKg: withWeight[withWeight.length - 1]?.weightKg ?? null,
  };
}

/**
 * Journey position from the first recorded weight to the goal.
 * Percent is clamped to 0–100 so a gain never renders a negative bar and
 * passing the goal never renders past the end.
 */
export function computeGoalProgress(input: {
  startWeightKg: number | null;
  currentWeightKg: number | null;
  goalWeightKg: number | null;
}): GoalProgress {
  const { startWeightKg, currentWeightKg, goalWeightKg } = input;
  const reached =
    currentWeightKg !== null &&
    goalWeightKg !== null &&
    currentWeightKg <= goalWeightKg;

  let percent = 0;
  if (
    startWeightKg !== null &&
    currentWeightKg !== null &&
    goalWeightKg !== null
  ) {
    const span = startWeightKg - goalWeightKg;
    if (span <= 0) {
      // A goal at or above the start weight cannot be drawn as a loss journey.
      percent = reached ? 100 : 0;
    } else {
      percent = ((startWeightKg - currentWeightKg) / span) * 100;
    }
  }
  percent = Math.min(100, Math.max(0, Math.round(percent)));

  return {
    startWeightKg,
    currentWeightKg,
    goalWeightKg,
    percent,
    toGoalKg:
      currentWeightKg !== null && goalWeightKg !== null
        ? round1(Math.max(0, currentWeightKg - goalWeightKg))
        : null,
    reached,
  };
}

const WEIGHT_MILESTONES: ReadonlyArray<{
  key: MilestoneKey;
  label: string;
  thresholdKg: number;
}> = [
  { key: "loss_2", label: "-2 kg", thresholdKg: 2 },
  { key: "loss_5", label: "-5 kg", thresholdKg: 5 },
  { key: "loss_10", label: "-10 kg", thresholdKg: 10 },
];

const STREAK_MILESTONES: ReadonlyArray<{
  key: MilestoneKey;
  label: string;
  days: number;
}> = [
  { key: "streak_7", label: "7-day streak", days: 7 },
  { key: "streak_30", label: "30-day streak", days: 30 },
];

/**
 * Fixed, server-computed badge set. `remainingLabel` is always honest: it is
 * derived from the recorded start weight and current streak.
 */
export function computeMilestones(input: {
  reportCount: number;
  startWeightKg: number | null;
  currentWeightKg: number | null;
  streakDays: number;
}): Milestone[] {
  const lossKg =
    input.startWeightKg !== null && input.currentWeightKg !== null
      ? input.startWeightKg - input.currentWeightKg
      : null;

  const first: Milestone = {
    key: "first_report",
    label: "First report",
    earned: input.reportCount > 0,
    remainingLabel:
      input.reportCount > 0 ? "Earned" : "Log your first check-in",
  };

  const weight = WEIGHT_MILESTONES.map((milestone) => {
    const earned = lossKg !== null && lossKg >= milestone.thresholdKg;
    const remaining =
      lossKg === null
        ? milestone.thresholdKg
        : Math.max(0, milestone.thresholdKg - lossKg);
    return {
      key: milestone.key,
      label: milestone.label,
      earned,
      remainingLabel: earned
        ? "Earned"
        : `${round1(remaining)} kg to ${milestone.label}`,
    };
  });

  const streaks = STREAK_MILESTONES.map((milestone) => {
    const earned = input.streakDays >= milestone.days;
    return {
      key: milestone.key,
      label: milestone.label,
      earned,
      remainingLabel: earned
        ? "Earned"
        : `${milestone.days - input.streakDays} more day${
            milestone.days - input.streakDays === 1 ? "" : "s"
          } to ${milestone.label}`,
    };
  });

  return [first, ...weight, ...streaks];
}

export function buildMotivation(
  points: readonly MotivationPoint[],
  options: { todayDateOnly: string; goalWeightKg: number | null },
): PortalMotivation {
  const { startWeightKg, currentWeightKg } = firstAndLatestWeight(points);
  const streakDays = computeStreakDays(points, options.todayDateOnly);
  const weekly = computeWeeklyDelta(points, options.todayDateOnly);
  const goal = computeGoalProgress({
    startWeightKg,
    currentWeightKg,
    goalWeightKg: options.goalWeightKg,
  });
  const milestones = computeMilestones({
    reportCount: points.length,
    startWeightKg,
    currentWeightKg,
    streakDays,
  });

  return {
    streakDays,
    reportCount: points.length,
    startWeightKg,
    currentWeightKg,
    weekly,
    goal,
    milestones,
    nextMilestone: milestones.find((milestone) => !milestone.earned) ?? null,
  };
}
