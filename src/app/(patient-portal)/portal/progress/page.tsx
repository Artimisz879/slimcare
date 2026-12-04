import type { Metadata } from "next";
import { Suspense } from "react";
import { ProgressCharts } from "@/components/progress/progress-charts";
import { MeasurementHistory, SectionHeading } from "@/components/portal/dashboard-cards";
import { PortalNav } from "@/components/portal/portal-nav";
import { TrendingUp } from "lucide-react";
import { loadPatientPageContext } from "@/lib/auth/patient-guards";
import { getPortalMeasurements, portalContextFromAuth } from "@/modules/portal/service";

export const metadata: Metadata = {
  title: "My progress",
  robots: { index: false, follow: false },
};

async function ProgressContent() {
  const auth = await loadPatientPageContext();
  const ctx = portalContextFromAuth(auth);
  const measurements = await getPortalMeasurements(ctx);

  const points = measurements.map((row) => ({
    id: row.id,
    measuredAt: row.measuredAt.toISOString(),
    weightKg: row.weightKg,
    bmi: row.bmi,
  }));

  return (
    <div>
      <header>
        <h1 className="portal-hello text-2xl font-semibold tracking-tight text-slate-900">
          My progress
        </h1>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          Every point comes from a real record for your account. Clinic entries and
          your own check-ins are labelled separately, and history is never rewritten.
        </p>
      </header>

      <PortalNav active="progress" />

      <div className="mt-5 space-y-4">
        {measurements.length === 0 ? (
          <section className="card p-6 text-center">
            <p className="text-sm font-semibold text-slate-900">No measurements yet</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-500">
              Your first check-in on Today starts the chart. Nothing here is estimated or
              filled in for you.
            </p>
          </section>
        ) : (
          <>
            <ProgressCharts points={points} />
            <section className="card overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-4">
                <SectionHeading
                  icon={TrendingUp}
                  title="Measurement history"
                  description="Only your own records. Newest first."
                />
              </div>
              <MeasurementHistory
                rows={[...measurements].reverse()}
                timezone={ctx.clinicTimezone}
              />
            </section>
          </>
        )}
      </div>
    </div>
  );
}

export default function ProgressPage() {
  return (
    <Suspense
      fallback={
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-40 rounded bg-slate-200/70" />
          <div className="h-64 rounded-2xl bg-slate-100" />
        </div>
      }
    >
      <ProgressContent />
    </Suspense>
  );
}
