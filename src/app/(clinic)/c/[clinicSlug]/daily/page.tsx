import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { DailyReportTable } from "@/components/daily-report/daily-report-table";
import { loadTenantContext } from "@/lib/auth/page-context";
import { getDailyReportHub } from "@/modules/daily-report/service";

export const metadata: Metadata = { title: "Daily reports" };

async function DailyContent({
  params,
}: {
  params: Promise<{ clinicSlug: string }>;
}) {
  const { clinicSlug } = await params;
  const result = await loadTenantContext(clinicSlug);
  if (!result.ok) {
    return <TenantAccessError error={result.error} />;
  }

  const { ctx } = result;
  const hub = await getDailyReportHub(ctx);

  return (
    <>
      <PageHeader
        eyebrow={ctx.clinicName}
        title="Daily reports"
        description="Who reported their weight today, who has gone quiet, and the latest trend for every patient account. One row per patient, read directly from progress records."
        actions={
          <Link href={`/c/${ctx.clinicSlug}`} className="btn-secondary">
            Overview
          </Link>
        }
      />

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <section className="card p-4">
          <p className="text-xs font-medium text-slate-600">Reported today</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">
            {hub.summary.reportedToday}
            <span className="text-sm font-normal text-slate-400">
              {" "}
              / {hub.summary.expectedPatients}
            </span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Active patient accounts</p>
        </section>
        <section className="card p-4">
          <p className="text-xs font-medium text-slate-600">Quiet 3+ days</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">
            {hub.summary.quiet3PlusCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {hub.summary.longGapCount} long gap 14d
          </p>
        </section>
        <section className="card p-4">
          <p className="text-xs font-medium text-slate-600">Weekly trend</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">
            {hub.summary.averageWeeklyChangeKg === null
              ? "—"
              : `${hub.summary.averageWeeklyChangeKg > 0 ? "+" : ""}${hub.summary.averageWeeklyChangeKg.toFixed(2)}`}
            {hub.summary.averageWeeklyChangeKg === null ? null : (
              <span className="text-sm font-normal text-slate-400"> kg</span>
            )}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Average per patient</p>
        </section>
        <section className="card p-4">
          <p className="text-xs font-medium text-slate-600">Not updated</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">
            {hub.summary.expectedPatients - hub.summary.reportedToday}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">No weight today</p>
        </section>
      </div>

      <section className="card mt-6 overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Patient daily table
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Sorted by urgency: long gaps first. Click a patient to open their
            Progress tab. Daily timezone: {ctx.clinicTimezone}.
          </p>
        </div>
        <DailyReportTable rows={hub.rows} clinicSlug={ctx.clinicSlug} />
      </section>
    </>
  );
}

export default function DailyReportsPage({
  params,
}: {
  params: Promise<{ clinicSlug: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DailyContent params={params} />
    </Suspense>
  );
}
