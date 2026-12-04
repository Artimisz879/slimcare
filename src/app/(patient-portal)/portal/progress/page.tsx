import type { Metadata } from "next";
import { Suspense } from "react";
import { JournalProgress } from "@/components/portal/journal/progress-trend";
import type { JournalPoint } from "@/components/portal/journal/trend";
import { dayLabel } from "@/components/portal/journal/trend";
import { loadPatientPageContext } from "@/lib/auth/patient-guards";
import { clinicDateOnly } from "@/modules/portal/daily";
import { getPortalMeasurements, portalContextFromAuth } from "@/modules/portal/service";

export const metadata: Metadata = {
  title: "Progress",
  robots: { index: false, follow: false },
};

function amount(value: number | null): string {
  if (value === null) return "—";
  return new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(value);
}

async function ProgressContent() {
  const auth = await loadPatientPageContext();
  const ctx = portalContextFromAuth(auth);
  const measurements = await getPortalMeasurements(ctx);
  const today = clinicDateOnly(new Date(), ctx.clinicTimezone);

  const points: JournalPoint[] = measurements.map((row) => ({
    day: clinicDateOnly(row.measuredAt, ctx.clinicTimezone),
    weight: row.weightKg,
    waist: row.waistCm,
  }));

  const recent = [...measurements].reverse().slice(0, 12);

  return (
    <>
      <h1 tabIndex={-1}>Progress</h1>
      <p className="pj-intro">Look back at the measurements you have recorded.</p>

      <div style={{ display: "grid", gap: 16 }}>
        <JournalProgress points={points} today={today} />

        <section className="pj-card">
          <h2>Recent entries</h2>
          {recent.length === 0 ? (
            <p className="pj-empty">No measurements yet.</p>
          ) : (
            <ul className="pj-entries">
              {recent.map((row) => (
                <li key={row.id}>
                  <strong>
                    {amount(row.weightKg)}
                    {row.weightKg !== null ? " kg" : ""}
                  </strong>
                  <span className="pj-muted">
                    {dayLabel(clinicDateOnly(row.measuredAt, ctx.clinicTimezone), "long")} ·{" "}
                    {row.source === "PATIENT_SELF" ? "Your check-in" : "Recorded by clinic"}
                  </span>
                  {row.waistCm !== null ? (
                    <span className="pj-muted">Waist · {amount(row.waistCm)} cm</span>
                  ) : null}
                  {row.systolic !== null || row.diastolic !== null ? (
                    <span className="pj-muted">
                      Blood pressure · {row.systolic ?? "—"} / {row.diastolic ?? "—"} mmHg
                    </span>
                  ) : null}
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

export default function ProgressPage() {
  return (
    <Suspense fallback={<p className="pj-intro">Loading your progress…</p>}>
      <ProgressContent />
    </Suspense>
  );
}
