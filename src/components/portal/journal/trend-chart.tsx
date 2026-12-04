import Link from "next/link";
import {
  buildSeries,
  chartGeometry,
  dayLabel,
  type JournalPoint,
  type TrendMetric,
} from "./trend";

function amount(value: number): string {
  return new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(value);
}

/**
 * Server-rendered measurement chart. No client JavaScript: the window and the
 * metric are decided by the page, so the SVG is complete in the first response.
 */
export function TrendCard({
  points,
  today,
  metric = "weight",
  rangeDays = 30,
  title,
  subtitle,
  linkHref,
  linkLabel = "View progress",
  showData = true,
  idSuffix = "trend",
}: {
  points: JournalPoint[];
  today: string;
  metric?: TrendMetric;
  rangeDays?: number;
  title: string;
  subtitle?: string;
  linkHref?: string;
  linkLabel?: string;
  showData?: boolean;
  idSuffix?: string;
}) {
  const series = buildSeries(points, metric, rangeDays, today);
  const geometry = chartGeometry(series, today);
  const washId = `pj-wash-${idSuffix}`;
  const axisStart = series.cutoff;

  return (
    <section className="pj-card">
      <div className="pj-card-head">
        <div>
          <h2>{title}</h2>
          {subtitle ? <p className="pj-muted">{subtitle}</p> : null}
        </div>
        {linkHref ? (
          <Link className="pj-textlink" href={linkHref}>
            {linkLabel}
          </Link>
        ) : null}
      </div>

      {series.latest !== null ? (
        <p className="pj-reading">
          {amount(series.latest)}{" "}
          <span>
            {series.unit} · latest in {series.rangeDays} days
          </span>
        </p>
      ) : null}

      {series.days.length === 0 ? (
        <p className="pj-empty">
          No {series.label.toLowerCase()} recorded in this window yet.
        </p>
      ) : (
        <>
          <svg
            className="pj-plot"
            viewBox="0 0 500 145"
            role="img"
            aria-label={`${series.label} from ${dayLabel(series.days[0].day)} to ${
              series.days[series.days.length - 1].day
            }: ${series.days.length} recorded ${
              series.days.length === 1 ? "day" : "days"
            }, latest ${amount(series.latest ?? 0)} ${series.unit}.`}
          >
            <defs>
              <linearGradient id={washId} x2="0" y2="1">
                <stop stopColor="#e7a4b7" stopOpacity="0.6" />
                <stop offset="1" stopColor="#e7a4b7" stopOpacity="0.04" />
              </linearGradient>
            </defs>
            <path d="M0 25H500 M0 74H500 M0 137H500" stroke="#e8dbe0" strokeDasharray="4 5" />
            {geometry.points.length > 1 ? (
              <>
                <polygon points={geometry.area} fill={`url(#${washId})`} />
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
            <span>{dayLabel(axisStart)}</span>
            <span>{dayLabel(today)}</span>
          </div>
          {showData ? (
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
          ) : null}
        </>
      )}
    </section>
  );
}
