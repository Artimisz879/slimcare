"use client";

import { useState } from "react";
import {
  buildSeries,
  chartGeometry,
  dayLabel,
  METRIC_LABEL,
  type JournalPoint,
  type TrendMetric,
} from "./trend";

function amount(value: number): string {
  return new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(value);
}

/** Progress controls. The dataset is small, so filtering happens in the browser. */
export function JournalProgress({
  points,
  today,
}: {
  points: JournalPoint[];
  today: string;
}) {
  const [metric, setMetric] = useState<TrendMetric>("weight");
  const [rangeDays, setRangeDays] = useState(30);
  const series = buildSeries(points, metric, rangeDays, today);
  const geometry = chartGeometry(series, today);

  return (
    <section className="pj-card">
      <div className="pj-card-head">
        <div>
          <h2>{METRIC_LABEL[metric]} trend</h2>
          <p className="pj-muted">Recorded measurements</p>
        </div>
        <label className="pj-range">
          Range
          <select
            value={rangeDays}
            onChange={(event) => setRangeDays(Number(event.target.value))}
          >
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
          </select>
        </label>
      </div>

      <div className="pj-switch" role="group" aria-label="Measurement">
        {(["weight", "waist"] as TrendMetric[]).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={metric === value}
            onClick={() => setMetric(value)}
          >
            {METRIC_LABEL[value]}
          </button>
        ))}
      </div>

      {series.latest !== null ? (
        <p className="pj-reading">
          {amount(series.latest)}{" "}
          <span>
            {series.unit} · latest in {rangeDays} days
          </span>
        </p>
      ) : null}

      {series.days.length === 0 ? (
        <p className="pj-empty">
          No {METRIC_LABEL[metric].toLowerCase()} recorded in the last {rangeDays} days.
        </p>
      ) : (
        <>
          <svg
            className="pj-plot"
            viewBox="0 0 500 145"
            role="img"
            aria-label={`${METRIC_LABEL[metric]} over the last ${rangeDays} days, ${series.days.length} recorded days, latest ${amount(
              series.latest ?? 0,
            )} ${series.unit}.`}
          >
            <defs>
              <linearGradient id="pj-wash-progress" x2="0" y2="1">
                <stop stopColor="#e7a4b7" stopOpacity="0.6" />
                <stop offset="1" stopColor="#e7a4b7" stopOpacity="0.04" />
              </linearGradient>
            </defs>
            <path d="M0 25H500 M0 74H500 M0 137H500" stroke="#e8dbe0" strokeDasharray="4 5" />
            {geometry.points.length > 1 ? (
              <>
                <polygon points={geometry.area} fill="url(#pj-wash-progress)" />
                <polyline
                  points={geometry.line}
                  fill="none"
                  stroke="#9a3f60"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
              </>
            ) : null}
            {geometry.points.map((point) => (
              <circle
                key={point.day}
                cx={point.x.toFixed(1)}
                cy={point.y.toFixed(1)}
                r="3.5"
                fill="#9a3f60"
              />
            ))}
          </svg>
          <div className="pj-axis">
            <span>{dayLabel(series.cutoff)}</span>
            <span>{dayLabel(today)}</span>
          </div>
          <details>
            <summary>Chart data</summary>
            <ul className="pj-chartdata">
              {[...series.days].reverse().map((entry) => (
                <li key={entry.day}>
                  <span>{dayLabel(entry.day)}</span>
                  <strong>
                    {amount(entry.value)} {series.unit}
                  </strong>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </section>
  );
}
