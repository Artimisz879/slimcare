/**
 * Pure helpers for the patient daily-update flow and the doctor quiet-streak
 * badge. Kept side-effect free so both the portal and doctor hub share exactly
 * the same date/classification rules and can be unit tested without a database.
 */

export type QuietStreakStatus =
  | "reported_today"
  | "recent"
  | "quiet_3d"
  | "long_gap_14d";

/** Calendar date in the clinic timezone, formatted YYYY-MM-DD. */
export function clinicDateOnly(now: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: timezone,
  }).format(now);
}

/** The stored convention for daily rows is UTC midnight of that calendar date. */
export function dayStartUtc(dateOnly: string): Date {
  return new Date(`${dateOnly}T00:00:00.000Z`);
}

export function dayBoundsUtc(dateOnly: string): { start: Date; end: Date } {
  const start = dayStartUtc(dateOnly);
  return {
    start,
    end: new Date(start.getTime() + 24 * 60 * 60 * 1000),
  };
}

export function isSameUtcDay(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

export interface DailyMergePlan {
  action: "create" | "update";
  rowId: string | null;
}

/**
 * A same-day re-submit updates the existing patient-self row; anything else
 * creates the day's row. Staff rows are never considered because the caller
 * queries source = patient_self only.
 */
export function planDailyMerge(
  existing: { id: string; measuredAt: Date } | null,
  targetDay: Date,
): DailyMergePlan {
  if (existing && isSameUtcDay(existing.measuredAt, targetDay)) {
    return { action: "update", rowId: existing.id };
  }
  return { action: "create", rowId: null };
}

/**
 * Doctor hub classification:
 * - reported today (0 days)
 * - recent (1–2 days, still healthy)
 * - quiet 3d (3–13 days)
 * - long gap 14d (14+ days or never reported)
 */
export function classifyQuietStreak(
  daysSinceLastReport: number | null,
): QuietStreakStatus {
  if (daysSinceLastReport === null || daysSinceLastReport >= 14) {
    return "long_gap_14d";
  }
  if (daysSinceLastReport <= 0) {
    return "reported_today";
  }
  if (daysSinceLastReport < 3) {
    return "recent";
  }
  return "quiet_3d";
}

export const QUIET_STREAK_LABELS: Record<QuietStreakStatus, string> = {
  reported_today: "Reported today",
  recent: "Recent",
  quiet_3d: "Quiet 3d",
  long_gap_14d: "Long gap 14d",
};
