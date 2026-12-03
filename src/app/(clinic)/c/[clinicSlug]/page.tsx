import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { loadTenantContext } from "@/lib/auth/page-context";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/dashboard/page-header";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { getClinicOverview } from "@/modules/clinics/service";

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
  const overview = await getClinicOverview(ctx);

  const cards = [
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

  return (
    <>
      <PageHeader
        eyebrow={ctx.clinicName}
        title={`Welcome, ${ctx.userName.split(" ")[0]}`}
        description="A live view of your clinic workspace. Every number below is read from the database for this clinic only."
        actions={
          <Link
            href={`/c/${ctx.clinicSlug}/registration`}
            className="btn-primary !w-auto"
          >
            Registration link
          </Link>
        }
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <section key={card.label} className="card p-5">
            <p className="text-sm font-medium text-slate-600">{card.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
              {formatCount(card.value)}
            </p>
            <p className="mt-1 text-xs leading-5 text-slate-500">{card.hint}</p>
          </section>
        ))}
      </div>

      {overview.totalPatients === 0 ? (
        <section className="card mt-6 border-brand-200 bg-brand-50/50 p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            No patients yet
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
            Share your registration QR code with patients. Submissions and
            patient records will appear here as soon as Phase 3 intake is
            switched on.
          </p>
          <Link
            href={`/c/${ctx.clinicSlug}/registration`}
            className="btn-secondary mt-4 !w-auto"
          >
            Open registration QR
          </Link>
        </section>
      ) : null}

      <section className="card mt-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Recent activity
            </h2>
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
