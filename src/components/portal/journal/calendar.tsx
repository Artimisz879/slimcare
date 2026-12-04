import Link from "next/link";
import {
  dayLabel,
  monthGrid,
  monthLabel,
  shiftMonth,
  type JournalPoint,
} from "./trend";

/**
 * Month calendar with recorded-day markers.
 *
 * Linked navigation instead of client state: every month and day is a real URL,
 * so it works with the back button, bookmarks and no JavaScript at all.
 */
export function JournalCalendar({
  points,
  month,
  today,
  selected,
  basePath = "/portal/history",
  caption = "Your calendar",
}: {
  points: JournalPoint[];
  month: string;
  today: string;
  selected?: string;
  basePath?: string;
  caption?: string;
}) {
  const recorded = new Set(points.map((point) => point.day));
  const { lead, cells } = monthGrid(month, today, recorded);
  const previous = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  const link = (targetMonth: string, targetDay?: string) => {
    const params = new URLSearchParams({ month: targetMonth });
    if (targetDay) params.set("day", targetDay);
    return `${basePath}?${params.toString()}`;
  };

  const selectedEntries = selected
    ? points.filter((point) => point.day === selected).length
    : 0;
  const selectedWeight = selected
    ? points.findLast((point) => point.day === selected && point.weight !== null)?.weight
    : null;

  return (
    <section className="pj-card" aria-labelledby="pj-calendar-heading">
      <h2 id="pj-calendar-heading">{caption}</h2>
      <div className="pj-month">
        <Link href={link(previous)} aria-label={`Previous month, ${monthLabel(previous)}`}>
          ‹
        </Link>
        <strong aria-live="polite">{monthLabel(month)}</strong>
        <Link href={link(next)} aria-label={`Next month, ${monthLabel(next)}`}>
          ›
        </Link>
      </div>
      <div className="pj-days" role="grid" aria-label={`${monthLabel(month)} calendar`}>
        {["M", "T", "W", "T", "F", "S", "S"].map((label, index) => (
          <span key={`${label}-${index}`} aria-hidden="true">
            {label}
          </span>
        ))}
        {Array.from({ length: lead }, (_, index) => (
          <i key={`lead-${index}`} aria-hidden="true" />
        ))}
        {cells.map((cell) => (
          <Link
            key={cell.day}
            href={link(month, cell.day)}
            aria-label={`${dayLabel(cell.day, "long")}${
              cell.recorded ? ", check-in recorded" : ""
            }`}
            aria-current={cell.isToday ? "date" : undefined}
            aria-pressed={cell.day === selected ? "true" : undefined}
            className={cell.recorded ? "pj-marked" : undefined}
          >
            {cell.date}
          </Link>
        ))}
      </div>
      {selected ? (
        <div className="pj-day-result" aria-live="polite">
          <b>{dayLabel(selected)}</b> ·{" "}
          {selectedEntries === 0
            ? "No check-ins"
            : `${selectedEntries} ${selectedEntries === 1 ? "check-in" : "check-ins"}${
                selectedWeight !== null && selectedWeight !== undefined
                  ? ` · ${selectedWeight} kg`
                  : ""
              }`}
        </div>
      ) : null}
    </section>
  );
}
