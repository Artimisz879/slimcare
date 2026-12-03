"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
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

function shortDate(value: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
  }).format(new Date(value));
}

function ChartCard({
  title,
  description,
  empty,
  children,
}: {
  title: string;
  description: string;
  empty: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="card p-5">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
      <div className="mt-4 h-64">
        {empty ? (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 px-6 text-center text-xs leading-5 text-slate-500">
            At least two recorded points are needed to show a trend.
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

export function ProgressCharts({ points }: { points: ProgressChartPoint[] }) {
  const weightData = points
    .filter((point) => point.weightKg !== null)
    .map((point) => ({
      date: shortDate(point.measuredAt),
      weight: point.weightKg,
    }));
  const bmiData = points
    .filter((point) => point.bmi !== null)
    .map((point) => ({
      date: shortDate(point.measuredAt),
      bmi: point.bmi,
    }));

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <ChartCard
        title="Weight over time"
        description="Recorded weight in kilograms. A line is drawn only when two or more measurements exist."
        empty={weightData.length < 2}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={weightData} margin={{ top: 8, right: 12, bottom: 8, left: 0 }}>
            <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={{ stroke: "#cbd5e1" }}
            />
            <YAxis
              unit=" kg"
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={58}
              domain={["auto", "auto"]}
            />
            <Tooltip
              formatter={(value) => [`${Number(value).toFixed(1)} kg`, "Weight"]}
              labelStyle={{ fontSize: 12 }}
              contentStyle={{ fontSize: 12, borderRadius: 8 }}
            />
            <Line
              type="monotone"
              dataKey="weight"
              stroke="#0d9488"
              strokeWidth={2}
              dot={{ r: 3, fill: "#0d9488" }}
              activeDot={{ r: 5 }}
              connectNulls
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="BMI over time"
        description="BMI is calculated server-side as kg/m² and displayed for tracking only — it is not a diagnosis."
        empty={bmiData.length < 2}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={bmiData} margin={{ top: 8, right: 12, bottom: 8, left: 0 }}>
            <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={{ stroke: "#cbd5e1" }}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={46}
              domain={["auto", "auto"]}
            />
            <Tooltip
              formatter={(value) => [Number(value).toFixed(2), "BMI"]}
              labelStyle={{ fontSize: 12 }}
              contentStyle={{ fontSize: 12, borderRadius: 8 }}
            />
            <Line
              type="monotone"
              dataKey="bmi"
              stroke="#0f766e"
              strokeWidth={2}
              dot={{ r: 3, fill: "#0f766e" }}
              activeDot={{ r: 5 }}
              connectNulls
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}
