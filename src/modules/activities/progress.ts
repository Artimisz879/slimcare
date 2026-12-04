/**
 * Pure activity-tracking maths. Side-effect free so the portal page, the
 * library page and the tests all share identical day-window and percentage
 * rules without touching a database.
 *
 * Dates use the project convention: a "day" is the clinic-local calendar date
 * (YYYY-MM-DD) and its stored instant is UTC midnight (`dayStartUtc`).
 */

export type ActivityStatus = "PLANNED" | "COMPLETED" | "SKIPPED";

export interface ActivityDayRow {
  activityKey: string;
  activityDate: Date;
  status: ActivityStatus;
  minutes: number;
}

export interface ActivityDay {
  /** Clinic-local calendar date, YYYY-MM-DD. */
  dateOnly: string;
  planned: number;
  completed: number;
  skipped: number;
  /** Completion percentage for the day, 0–100, rounded. 0 when nothing planned. */
  percent: number;
  completedMinutes: number;
}

export interface ActivitySummary {
  today: ActivityDay;
  /** Completed activities inside the trailing 7-day window (today included). */
  weekCompleted: number;
  /** Days in that window with at least one completed activity. */
  weekActiveDays: number;
  /** Completed activities inside the trailing 30-day window (today included). */
  monthCompleted: number;
  monthActiveDays: number;
  /** True when at least one activity is still planned for today. */
  hasPendingToday: boolean;
}

/** The trailing `days` calendar dates ending at `todayDateOnly`, oldest first. */
export function trailingDates(todayDateOnly: string, days: number): string[] {
  const start = new Date(`${todayDateOnly}T00:00:00.000Z`);
  const dates: string[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = new Date(start.getTime() - offset * 24 * 60 * 60 * 1000);
    dates.push(day.toISOString().slice(0, 10));
  }
  return dates;
}

/** Stored instant → the calendar date it represents (UTC midnight convention). */
export function dateOnlyOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function completionPercent(completed: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return Math.round((completed / total) * 100);
}

/** One day's counts. Skipped activities count as neither done nor pending. */
export function summariseDay(
  rows: Pick<ActivityDayRow, "activityDate" | "status" | "minutes">[],
  dateOnly: string,
): ActivityDay {
  let planned = 0;
  let completed = 0;
  let skipped = 0;
  let completedMinutes = 0;
  for (const row of rows) {
    if (dateOnlyOf(row.activityDate) !== dateOnly) {
      continue;
    }
    if (row.status === "COMPLETED") {
      completed += 1;
      completedMinutes += row.minutes;
    } else if (row.status === "SKIPPED") {
      skipped += 1;
    } else {
      planned += 1;
    }
  }
  return {
    dateOnly,
    planned,
    completed,
    skipped,
    percent: completionPercent(completed, completed + planned),
    completedMinutes,
  };
}

/**
 * Windowed summary. Only COMPLETED rows count towards consistency — marking an
 * activity skipped never lowers a patient's numbers, and a day with nothing
 * planned is simply empty rather than a failure.
 */
export function summariseActivities(
  rows: ActivityDayRow[],
  todayDateOnly: string,
): ActivitySummary {
  const week = new Set(trailingDates(todayDateOnly, 7));
  const month = new Set(trailingDates(todayDateOnly, 30));

  let weekCompleted = 0;
  let monthCompleted = 0;
  const weekDays = new Set<string>();
  const monthDays = new Set<string>();

  for (const row of rows) {
    if (row.status !== "COMPLETED") {
      continue;
    }
    const day = dateOnlyOf(row.activityDate);
    if (week.has(day)) {
      weekCompleted += 1;
      weekDays.add(day);
    }
    if (month.has(day)) {
      monthCompleted += 1;
      monthDays.add(day);
    }
  }

  const today = summariseDay(rows, todayDateOnly);

  return {
    today,
    weekCompleted,
    weekActiveDays: weekDays.size,
    monthCompleted,
    monthActiveDays: monthDays.size,
    hasPendingToday: today.planned > 0,
  };
}

/** Compact per-day series for the history strip, oldest first. */
export function dailySeries(
  rows: ActivityDayRow[],
  todayDateOnly: string,
  days = 14,
): ActivityDay[] {
  return trailingDates(todayDateOnly, days).map((dateOnly) =>
    summariseDay(rows, dateOnly),
  );
}
