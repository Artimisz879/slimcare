import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { JournalCalendar } from "@/components/portal/journal/calendar";
import type { JournalPoint } from "@/components/portal/journal/trend";
import { dayLabel } from "@/components/portal/journal/trend";
import { loadPatientPageContext } from "@/lib/auth/patient-guards";
import { clinicDateOnly } from "@/modules/portal/daily";
import { getPortalMeasurements, portalContextFromAuth } from "@/modules/portal/service";

export const metadata: Metadata = {
  title: "History",
  robots: { index: false, follow: false },
};

function amount(value: number | null): string {
  if (value === null) return "—";
  return new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(value);
}

function firstString(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

async function HistoryContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const auth = await loadPatientPageContext();
  const ctx = portalContextFromAuth(auth);
  const measurements = await getPortalMeasurements(ctx);
  const today = clinicDateOnly(new Date(), ctx.clinicTimezone);

  const points: JournalPoint[] = measurements.map((row) => ({
    day: clinicDateOnly(row.measuredAt, ctx.clinicTimezone),
    weight: row.weightKg,
    waist: row.waistCm,
  }));

  const rowsByDay = new Map<string, typeof measurements>();
  for (const row of measurements) {
    const day = clinicDateOnly(row.measuredAt, ctx.clinicTimezone);
    rowsByDay.set(day, [...(rowsByDay.get(day) ?? []), row]);
  }

  const monthParam = firstString(raw.month);
  const month = /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : today.slice(0, 7);
  const dayParam = firstString(raw.day);
  const selected = /^\d{4}-\d{2}-\d{2}$/.test(dayParam) ? dayParam : today;
  const entries = [...(rowsByDay.get(selected) ?? [])].reverse();

  return (
    <>
      <h1 tabIndex={-1}>History</h1>
      <p className="pj-intro">Choose a date to revisit your check-ins.</p>

      <div className="pj-dashboard pj-history">
        <JournalCalendar
          points={points}
          month={month}
          today={today}
          selected={selected}
          caption="Your calendar"
        />
        <section className="pj-card">
          <h2>{dayLabel(selected, "long")}</h2>
          {entries.length === 0 ? (
            <>
              <p className="pj-empty">No check-ins for this date.</p>
              <Link className="pj-textlink" href="/portal/check-in">
                Log today&apos;s check-in
              </Link>
            </>
          ) : (
            <ul className="pj-entries">
              {entries.map((row) => (
                <li key={row.id}>
                  <strong>
                    {amount(row.weightKg)}
                    {row.weightKg !== null ? " kg" : ""}
                  </strong>
                  {row.waistCm !== null ? (
                    <span className="pj-muted">Waist · {amount(row.waistCm)} cm</span>
                  ) : null}
                  {row.systolic !== null || row.diastolic !== null ? (
                    <span className="pj-muted">
                      Blood pressure · {row.systolic ?? "—"} / {row.diastolic ?? "—"} mmHg
                    </span>
                  ) : null}
                  <span className="pj-muted">
                    {row.source === "PATIENT_SELF" ? "Your check-in" : "Recorded by clinic"}
                  </span>
                  {row.note ? <p>{row.note}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

export default function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<p className="pj-intro">Loading your history…</p>}>
      <HistoryContent searchParams={searchParams} />
    </Suspense>
  );
}
