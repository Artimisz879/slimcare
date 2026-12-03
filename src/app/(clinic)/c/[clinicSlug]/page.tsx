import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { loadTenantContext } from "@/lib/auth/page-context";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/dashboard/page-header";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { getClinicOverview } from "@/modules/clinics/service";
import { getDailyReportHub } from "@/modules/daily-report/service";
import { QUIET_STREAK_LABELS } from "@/modules/portal/daily";

export const metadata: Metadata = { title: "Clinic overview" };

function formatCount(value: number | null): string {
  return value === null ? "—" : new Intl.NumberFormat("en-MY").format(value);
}

function formatActivityDate(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  }).format(date);
}

function formatTrailingDate(date: string | null): string {
  if (!date) {
    return "never";
  }
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00.000Z`));
}

async function OverviewContent({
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
  const [overview, hub] = await Promise.all([
    getClinicOverview(ctx),
    getDailyReportHub(ctx),
  ]);

  const operationsCards = [
    {
      label: "Total patients",
      value: overview.totalPatients,
      hint: "Active records in this clinic",
    },
    {
      label: "New registrations",
      value: overview.newRegistrations,
      hint: "Created in the last 30 days",
    },
    {
      label: "Pending submissions",
      value: overview.pendingSubmissions,
      hint:
        overview.pendingSubmissions === null
          ? "Not available for your role"
          : "Submitted and waiting for review",
    },
    {
      label: "Incomplete forms",
      value: overview.incompleteForms,
      hint:
        overview.incompleteForms === null
          ? "Not available for your role"
          : "Saved intake drafts",
    },
    {
      label: "Upcoming appointments",
      value: overview.upcomingAppointments,
      hint:
        overview.upcomingAppointments === null
          ? "Not available for your role"
          : "Scheduled from today",
    },
    {
      label: "Active staff",
      value: overview.activeStaff,
      hint: "Members with active access",
    },
  ];

  const weekly = hub.summary.averageWeeklyChangeKg;

  return (
    <>
      <PageHeader
        eyebrow={ctx.clinicName}
        title={`Welcome, ${ctx.userName.split(" ")[0]}`}
        description="The heart of your clinic day: who reported, who has gone quiet and how weight is trending. Clinic administration stays available below."
        actions={
          <>
            <Link href={`/c/${ctx.clinicSlug}/daily`} className="btn-primary !w-auto">
              Daily reports
            </Link>
            <Link
              href={`/c/${ctx.clinicSlug}/registration`}
              className="btn-secondary"
            >
              Registration QR
            </Link>
          </>
        }
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <section className="card border-brand-200 bg-brand-50/40 p-5">
          <p className="text-sm font-medium text-slate-700">Today reports</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            {hub.summary.reportedToday}
            <span className="text-base font-normal text-slate-400">
              {" "}
              / {hub.summary.expectedPatients}
            </span>
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Patients with a weight today / active patient accounts.
          </p>
        </section>

        <section className="card p-5">
          <p className="text-sm font-medium text-slate-700">No update 3+ days</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            {hub.summary.quiet3PlusCount}
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            {hub.summary.longGapCount} patient
            {hub.summary.longGapCount === 1 ? "" : "s"} in a long gap (14d+).
          </p>
        </section>

        <section className="card p-5">
          <p className="text-sm font-medium text-slate-700">Weekly weight trend</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            {weekly === null
              ? "—"
              : `${weekly > 0 ? "+" : ""}${weekly.toFixed(2)}`}
            {weekly === null ? null : (
              <span className="text-base font-normal text-slate-400"> kg</span>
            )}
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Average change per patient with a 7-day baseline.
          </p>
        </section>
      </div>

      <section className="card mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Patients needing a nudge
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Last weight report is 3 or more days old, or no report yet.
            </p>
          </div>
          <Link
            href={`/c/${ctx.clinicSlug}/daily`}
            className="text-xs font-semibold text-brand-700 hover:text-brand-800"
          >
            Open full daily table
          </Link>
        </div>

        {hub.summary.quietPatients.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              Everyone is up to date
            </p>
            <p className="mt-1 text-xs text-slate-500">
              No active patient account has a 3-day gap.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {hub.summary.quietPatients.slice(0, 6).map((patient) => (
              <li key={patient.patientId}>
                <Link
                  href={`/c/${ctx.clinicSlug}/patients/${patient.patientId}?tab=progress`}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 transition hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] text-slate-500">
                      {patient.patientCode}
                    </p>
                    <p className="truncate text-sm font-medium text-slate-900">
                      {patient.patientName}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-slate-500">
                      Last {formatTrailingDate(patient.lastReportDate)}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        patient.status === "long_gap_14d"
                          ? "bg-rose-50 text-rose-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {QUIET_STREAK_LABELS[patient.status]}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <details className="card mt-6 overflow-hidden">
        <summary className="flex cursor-pointer items-center justify-between gap-3 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Clinic operations
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Patient records, intake queue, appointments, staff and audit
              activity.
            </p>
          </div>
          <span className="text-xs font-semibold text-brand-700">
            Show details
          </span>
        </summary>

        <div className="border-t border-slate-100 px-5 py-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {operationsCards.map((card) => (
              <section key={card.label} className="rounded-xl border border-slate-200 p-4">
                <p className="text-sm font-medium text-slate-600">{card.label}</p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                  {formatCount(card.value)}
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{card.hint}</p>
              </section>
            ))}
          </div>

          <section className="mt-5 rounded-xl border border-slate-200 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Recent activity
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Audit events written for this clinic.
                </p>
              </div>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
                {ctx.role.replaceAll("_", " ").toLowerCase()}
              </span>
            </div>

            {overview.recentActivity.length === 0 ? (
              <div className="mt-5 rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No activity recorded yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Clinic profile and staff changes will be listed here.
                </p>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100">
                {overview.recentActivity.map((event) => (
                  <li
                    key={event.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800">
                        {event.summary ?? event.action}
                      </p>
                      <p className="text-xs text-slate-500">{event.action}</p>
                    </div>
                    <time
                      className="text-xs text-slate-500"
                      dateTime={event.createdAt.toISOString()}
                    >
                      {formatActivityDate(event.createdAt, ctx.clinicTimezone)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </details>

      {overview.totalPatients === 0 ? (
        <section className="card mt-6 border-brand-200 bg-brand-50/50 p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            No patients yet
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
            Share your registration QR code with patients. After they submit,
            they can create a portal account and start daily weight reporting.
          </p>
          <Link
            href={`/c/${ctx.clinicSlug}/registration`}
            className="btn-secondary mt-4 !w-auto"
          >
            Open registration QR
          </Link>
        </section>
      ) : null}
    </>
  );
}

export default function ClinicOverviewPage({
  params,
}: {
  params: Promise<{ clinicSlug: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OverviewContent params={params} />
    </Suspense>
  );
}
