/**
 * Pure helpers for the patient journal charts and calendar.
 *
 * Days are clinic-local `YYYY-MM-DD` keys produced by the data layer, so every
 * calculation here is calendar arithmetic with no timezone ambiguity.
 */

export interface JournalPoint {
  day: string;
  weight: number | null;
  waist: number | null;
}

export type TrendMetric = "weight" | "waist";

export const METRIC_LABEL: Record<TrendMetric, string> = {
  weight: "Weight",
  waist: "Waist",
};

export const METRIC_UNIT: Record<TrendMetric, string> = {
  weight: "kg",
  waist: "cm",
};

export function shiftDay(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function shiftMonth(month: string, delta: number): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 7);
}

export function monthLabel(month: string): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function dayLabel(day: string, style: "short" | "long" = "short"): string {
  const date = new Date(`${day}T00:00:00Z`);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    ...(style === "short"
      ? { day: "numeric", month: "short" }
      : { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
  }).format(date);
}

export interface TrendSeries {
  metric: TrendMetric;
  unit: string;
  label: string;
  days: Array<{ day: string; value: number }>;
  latest: number | null;
  cutoff: string;
  rangeDays: number;
}

/**
 * Keeps one reading per day (the newest) so two check-ins on the same date do
 * not draw a vertical spike, then trims to the requested window.
 */
export function buildSeries(
  points: JournalPoint[],
  metric: TrendMetric,
  rangeDays: number,
  today: string,
): TrendSeries {
  const cutoff = shiftDay(today, -(rangeDays - 1));
  const perDay = new Map<string, { day: string; value: number }>();

  for (const point of [...points].sort((a, b) => a.day.localeCompare(b.day))) {
    const value = point[metric];
    if (value === null || value === undefined) continue;
    if (point.day < cutoff) continue;
    perDay.set(point.day, { day: point.day, value });
  }

  const days = [...perDay.values()];
  return {
    metric,
    unit: METRIC_UNIT[metric],
    label: METRIC_LABEL[metric],
    days,
    latest: days.length ? days[days.length - 1].value : null,
    cutoff,
    rangeDays,
  };
}

export interface ChartGeometry {
  points: Array<{ day: string; value: number; x: number; y: number }>;
  area: string;
  line: string;
}

const LEFT = 8;
const WIDTH = 484;
const TOP = 8;
const HEIGHT = 122;
const BASE = TOP + HEIGHT;

export function chartGeometry(series: TrendSeries, today: string): ChartGeometry {
  const values = series.days.map((entry) => entry.value);
  const low = Math.min(...values) - 0.5;
  const high = Math.max(...values) + 0.5;
  const span = high - low || 1;
  const spanDays = Math.max(1, series.rangeDays - 1);

  const points = series.days.map((entry) => {
    const offsetFromToday = Math.round(
      (Date.parse(`${entry.day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
        86_400_000,
    );
    const ratio = Math.min(1, Math.max(0, (offsetFromToday + spanDays) / spanDays));
    return {
      ...entry,
      x: LEFT + ratio * WIDTH,
      y: TOP + HEIGHT - ((entry.value - low) / span) * HEIGHT,
    };
  });

  const line = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const area = points.length
    ? `${points[0].x.toFixed(1)},${BASE} ${line} ${points[points.length - 1].x.toFixed(1)},${BASE}`
    : "";

  return { points, area, line };
}

export interface CalendarCell {
  day: string;
  date: number;
  recorded: boolean;
  isToday: boolean;
}

export function monthGrid(
  month: string,
  today: string,
  recordedDays: Set<string>,
): { lead: number; cells: CalendarCell[] } {
  const first = new Date(`${month}-01T00:00:00Z`);
  const lead = (first.getUTCDay() + 6) % 7; // Monday-first grid
  const total = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();

  const cells: CalendarCell[] = Array.from({ length: total }, (_, index) => {
    const day = `${month}-${String(index + 1).padStart(2, "0")}`;
    return {
      day,
      date: index + 1,
      recorded: recordedDays.has(day),
      isToday: day === today,
    };
  });

  return { lead, cells };
}
