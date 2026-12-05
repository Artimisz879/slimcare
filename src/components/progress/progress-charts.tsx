"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface ProgressChartPoint {
  id: string;
  measuredAt: string;
  weightKg: number | null;
  bmi: number | null;
}

interface ChartDatum {
  date: string;
  fullDate: string;
  value: number;
  monthStart: boolean;
}

const WEIGHT_MILESTONES = [2, 5, 10] as const;

function formatFullDate(value: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

function formatMonthTick(value: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(new Date(value));
}

function monthKey(value: string): string {
  const date = new Date(value);
  return `${date.getUTCFullYear()}-${date.getUTCMonth()}`;
}

function toDatum(
  points: ProgressChartPoint[],
  pick: (point: ProgressChartPoint) => number | null,
): ChartDatum[] {
  let previousMonth = "";
  const rows: ChartDatum[] = [];
  for (const point of points) {
    const value = pick(point);
    if (value === null) {
      continue;
    }
    const key = monthKey(point.measuredAt);
    rows.push({
      date: point.measuredAt,
      fullDate: formatFullDate(point.measuredAt),
      value,
      monthStart: key !== previousMonth,
    });
    previousMonth = key;
  }
  return rows;
}

function EmptyTrend({ copy }: { copy: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-brand-200 bg-gradient-to-b from-brand-50/70 to-white px-6 text-center">
      <div className="relative flex h-16 w-28 items-end justify-center gap-1.5" aria-hidden="true">
        <span className="h-5 w-4 rounded-t bg-brand-200" />
        <span className="h-9 w-4 rounded-t bg-brand-300" />
        <span className="h-14 w-4 rounded-t bg-brand-500" />
        <span className="absolute -top-1 right-3 h-3 w-3 rounded-full border-2 border-brand-400" />
        <span className="absolute -top-3 left-4 h-2 w-2 rounded-full bg-brand-300" />
      </div>
      <p className="mt-3 text-sm font-semibold text-brand-900">
        Your trend starts with two check-ins
      </p>
      <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">{copy}</p>
    </div>
  );
}

function ChartCard({
  title,
  description,
  empty,
  emptyCopy,
  children,
}: {
  title: string;
  description: string;
  empty: boolean;
  emptyCopy: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card p-5">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
      <div className="mt-4 h-64">
        {empty ? <EmptyTrend copy={emptyCopy} /> : children}
      </div>
    </section>
  );
}

function ChartTooltip({
  active,
  payload,
  unit,
  precision,
}: {
  active?: boolean;
  payload?: Array<{ payload?: ChartDatum }>;
  unit: string;
  precision: number;
}) {
  const datum = payload?.[0]?.payload;
  if (!active || !datum) {
    return null;
  }
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="font-medium text-slate-500">{datum.fullDate}</p>
      <p className="mt-0.5 font-semibold text-slate-900">
        {datum.value.toFixed(precision)} {unit}
      </p>
    </div>
  );
}

/** First chart point where the cumulative loss reaches each threshold. */
function milestoneDots(data: ChartDatum[]): Array<{
  threshold: number;
  date: string;
  value: number;
}> {
  if (data.length === 0) {
    return [];
  }
  const start = data[0].value;
  const found: Array<{ threshold: number; date: string; value: number }> = [];
  const reached = new Set<number>();
  for (const datum of data) {
    const loss = start - datum.value;
    for (const threshold of WEIGHT_MILESTONES) {
      if (!reached.has(threshold) && loss >= threshold) {
        reached.add(threshold);
        found.push({ threshold, date: datum.date, value: datum.value });
      }
    }
  }
  return found;
}

export function ProgressCharts({ points }: { points: ProgressChartPoint[] }) {
  const weightData = toDatum(points, (point) => point.weightKg);
  const bmiData = toDatum(points, (point) => point.bmi);
  const weightMonthTicks = weightData
    .filter((datum) => datum.monthStart)
    .map((datum) => datum.date);
  const bmiMonthTicks = bmiData
    .filter((datum) => datum.monthStart)
    .map((datum) => datum.date);
  const markers = milestoneDots(weightData);

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <ChartCard
        title="Weight over time"
        description="Your recorded weight in kilograms, grouped by month. Milestone medals appear when your loss from the first check-in reaches them."
        empty={weightData.length < 2}
        emptyCopy="Log today's weight, then add one more day. Two honest points are enough to draw your line — no guessing."
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={weightData} margin={{ top: 18, right: 14, bottom: 8, left: 0 }}>
            <defs>
              <linearGradient id="weightAreaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#c55c69" stopOpacity={0.38} />
                <stop offset="100%" stopColor="#c55c69" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#f0ddd6" strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              ticks={weightMonthTicks}
              interval={0}
              tickFormatter={formatMonthTick}
              tick={{ fontSize: 11, fill: "#7a5d64" }}
              tickLine={false}
              axisLine={{ stroke: "#e2c8c0" }}
            />
            <YAxis
              unit=" kg"
              tick={{ fontSize: 11, fill: "#7a5d64" }}
              tickLine={false}
              axisLine={false}
              width={58}
              domain={["auto", "auto"]}
            />
            <Tooltip
              content={<ChartTooltip unit="kg" precision={1} />}
              labelStyle={{ fontSize: 12 }}
              contentStyle={{ fontSize: 12, borderRadius: 8 }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="#a93f58"
              strokeWidth={2.5}
              fill="url(#weightAreaFill)"
              dot={{ r: 3, fill: "#a93f58", strokeWidth: 0 }}
              activeDot={{ r: 5 }}
              connectNulls
            />
            {markers.map((marker) => (
              <ReferenceDot
                key={marker.threshold}
                x={marker.date}
                y={marker.value}
                r={5}
                fill="#8c3248"
                stroke="#ffffff"
                strokeWidth={2}
                label={{
                  value: `-${marker.threshold} kg`,
                  position: "top",
                  fill: "#8c3248",
                  fontSize: 10,
                  fontWeight: 600,
                }}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="BMI over time"
        description="BMI is calculated server-side as kg/m² and displayed for tracking only — it is not a diagnosis."
        empty={bmiData.length < 2}
        emptyCopy="BMI appears once your weight and height are both recorded on two different days."
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={bmiData} margin={{ top: 18, right: 14, bottom: 8, left: 0 }}>
            <CartesianGrid stroke="#f0ddd6" strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              ticks={bmiMonthTicks}
              interval={0}
              tickFormatter={formatMonthTick}
              tick={{ fontSize: 11, fill: "#7a5d64" }}
              tickLine={false}
              axisLine={{ stroke: "#e2c8c0" }}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "#7a5d64" }}
              tickLine={false}
              axisLine={false}
              width={46}
              domain={["auto", "auto"]}
            />
            <Tooltip
              content={<ChartTooltip unit="BMI" precision={2} />}
              labelStyle={{ fontSize: 12 }}
              contentStyle={{ fontSize: 12, borderRadius: 8 }}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke="#8c3248"
              strokeWidth={2}
              dot={{ r: 3, fill: "#8c3248" }}
              activeDot={{ r: 5 }}
              connectNulls
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}
