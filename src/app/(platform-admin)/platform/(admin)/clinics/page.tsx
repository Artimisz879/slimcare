import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/dashboard/page-header";
import { CreateClinicForm } from "@/components/platform/create-clinic-form";
import { ClinicStatusAction } from "@/components/platform/clinic-status-action";
import { listPlatformClinics } from "@/modules/platform/service";

export const metadata: Metadata = { title: "Platform clinics" };

function formatDate(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeZone: timezone,
  }).format(date);
}

async function Content() {
  const clinics = await listPlatformClinics();
  const active = clinics.filter((clinic) => clinic.status === "ACTIVE").length;
  const suspended = clinics.filter(
    (clinic) => clinic.status === "SUSPENDED",
  ).length;

  const stats = [
    { label: "Clinics", value: clinics.length },
    { label: "Active", value: active },
    { label: "Suspended", value: suspended },
    {
      label: "Staff memberships",
      value: clinics.reduce((total, clinic) => total + clinic.memberships, 0),
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Platform administration"
        title="Clinics"
        description="Create and manage clinic workspaces. Platform administrators see workspace metadata and usage only — never patient, consultation, document or form-answer records."
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <section key={stat.label} className="card p-5">
            <p className="text-sm font-medium text-slate-600">{stat.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
              {stat.value}
            </p>
          </section>
        ))}
      </div>

      <section className="card mt-6 p-6">
        <h2 className="text-sm font-semibold text-slate-900">
          Registered clinics
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Suspending a clinic revokes its active sessions and blocks workspace
          access while retaining all data.
        </p>

        {clinics.length === 0 ? (
          <div className="mt-5 rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center">
            <p className="text-sm font-medium text-slate-700">
              No clinics registered
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Create the first clinic workspace with the form below.
            </p>
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
              <thead>
                <tr className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <th className="py-2 pr-4">Clinic</th>
                  <th className="py-2 pr-4">Owner</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Usage</th>
                  <th className="py-2 pr-4">Created</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clinics.map((clinic) => (
                  <tr key={clinic.id}>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900">{clinic.name}</p>
                      <p className="font-mono text-xs text-slate-500">
                        /c/{clinic.slug}
                      </p>
                      <p className="text-xs text-slate-400">{clinic.timezone}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="text-slate-700">{clinic.ownerName ?? "—"}</p>
                      <p className="text-xs text-slate-500">
                        {clinic.ownerEmail ?? "No owner membership"}
                      </p>
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          clinic.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700"
                            : clinic.status === "SUSPENDED"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {clinic.status.toLowerCase()}
                      </span>
                      {clinic.suspendedReason ? (
                        <p className="mt-1 max-w-48 text-xs text-slate-500">
                          {clinic.suspendedReason}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-500">
                      <p>{clinic.memberships} membership{clinic.memberships === 1 ? "" : "s"}</p>
                      <p>{clinic.patients} patient record{clinic.patients === 1 ? "" : "s"}</p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-500">
                      {formatDate(clinic.createdAt, clinic.timezone)}
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex justify-end">
                        <ClinicStatusAction
                          clinicId={clinic.id}
                          status={clinic.status}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <CreateClinicForm />
    </>
  );
}

export default function PlatformClinicsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
