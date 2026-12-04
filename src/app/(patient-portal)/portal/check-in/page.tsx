import type { Metadata } from "next";
import { Suspense } from "react";
import { JournalCheckInForm } from "@/components/portal/journal/check-in-form";
import { dayLabel } from "@/components/portal/journal/trend";
import { loadPatientPageContext } from "@/lib/auth/patient-guards";
import { clinicDateOnly } from "@/modules/portal/daily";
import { getPortalMeasurements, portalContextFromAuth } from "@/modules/portal/service";

export const metadata: Metadata = {
  title: "Daily check-in",
  robots: { index: false, follow: false },
};

async function CheckInContent() {
  const auth = await loadPatientPageContext();
  const ctx = portalContextFromAuth(auth);
  const measurements = await getPortalMeasurements(ctx);
  const today = clinicDateOnly(new Date(), ctx.clinicTimezone);

  const todayRow = measurements.findLast(
    (row) => clinicDateOnly(row.measuredAt, ctx.clinicTimezone) === today,
  );
  const latest = measurements[measurements.length - 1] ?? null;
  const source = todayRow ?? latest;

  return (
    <>
      <h1 tabIndex={-1}>Daily check-in</h1>
      <p className="pj-intro">Take a moment to record today&apos;s measurements.</p>
      <JournalCheckInForm
        dateLabel={dayLabel(today, "long")}
        hasToday={Boolean(todayRow)}
        defaults={{
          weight: source?.weightKg != null ? String(source.weightKg) : "",
          waistCm: source?.waistCm != null ? String(source.waistCm) : "",
          systolic: source?.systolic != null ? String(source.systolic) : "",
          diastolic: source?.diastolic != null ? String(source.diastolic) : "",
          note: "",
        }}
      />
    </>
  );
}

export default function CheckInPage() {
  return (
    <Suspense fallback={<p className="pj-intro">Loading your check-in…</p>}>
      <CheckInContent />
    </Suspense>
  );
}
