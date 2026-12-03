import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { loadTenantContext } from "@/lib/auth/page-context";
import { listPatients } from "@/modules/patients/service";
import { defaultReportRange } from "@/modules/reporting/schemas";
import { canExportReports } from "@/modules/progress/service";

export const metadata: Metadata = { title: "Reports" };

async function Content({ params }: { params: Promise<{ clinicSlug: string }> }) {
  const { clinicSlug } = await params;
  const result = await loadTenantContext(clinicSlug);
  if (!result.ok) {
    return <TenantAccessError error={result.error} />;
  }

  const { ctx } = result;
  if (!canExportReports(ctx)) {
    return (
      <>
        <PageHeader
          eyebrow={ctx.clinicName}
          title="Reports"
          description="Server-generated PDF reports for this clinic."
        />
        <section className="card mt-6 p-6">
          <h2 className="text-sm font-semibold text-slate-900">Report access</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Your role cannot export clinic reports. Owners, administrators and
            doctors can generate and download reports; nurses can record
            measurements but cannot export them.
          </p>
        </section>
      </>
    );
  }

  const patients = await listPatients(ctx, {
    q: "",
    status: "",
    archived: "active",
    page: 1,
    pageSize: 50,
    sort: "name",
    dir: "asc",
  });
  const range = defaultReportRange();
  const downloadBase = `/c/${ctx.clinicSlug}/reports/download`;

  return (
    <>
      <PageHeader
        eyebrow={ctx.clinicName}
        title="Reports"
        description="Every report is generated on the server from clinic-scoped records, requires an authenticated clinic membership and writes a report_generated audit event. PDFs are streamed and never stored in a public folder."
        actions={
          <Link href={`/c/${ctx.clinicSlug}/patients`} className="btn-secondary">
            Patient directory
          </Link>
        }
      />

      <div className="mt-6 grid gap-5 xl:grid-cols-2">
        <section className="card p-6">
          <h2 className="text-sm font-semibold text-slate-900">Patient progress report</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Clinic details, patient code and name, generation date, complete
            measurement history and a BMI trend. Consultation history is included
            only when the consultations module is present in this build.
          </p>
          {patients.rows.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
              No active patients are available yet.
            </p>
          ) : (
            <form
              action={downloadBase}
              method="get"
              className="mt-4 space-y-3"
            >
              <input type="hidden" name="type" value="patient" />
              <div>
                <label htmlFor="report-patient" className="field-label">
                  Patient
                </label>
                <select
                  id="report-patient"
                  name="patientId"
                  className="field-input"
                  required
                  defaultValue=""
                >
                  <option value="" disabled>
                    Choose a patient
                  </option>
                  {patients.rows.map((patient) => (
                    <option key={patient.id} value={patient.id}>
                      {patient.patientCode} — {patient.fullName}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Showing up to 50 patients by name. Open a patient profile to
                  download from their Progress tab if they are not listed.
                </p>
              </div>
              <button type="submit" className="btn-primary !w-auto">
                Download patient PDF
              </button>
            </form>
          )}
        </section>

        <section className="card p-6">
          <h2 className="text-sm font-semibold text-slate-900">Clinic activity report</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Patient registrations created inside the selected date range, with
            patient code, name, registration time and status. The range uses UTC
            calendar days.
          </p>
          <form action={downloadBase} method="get" className="mt-4 space-y-3">
            <input type="hidden" name="type" value="activity" />
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="report-from" className="field-label">
                  From
                </label>
                <input
                  id="report-from"
                  name="from"
                  type="date"
                  className="field-input"
                  defaultValue={range.from}
                  required
                />
              </div>
              <div>
                <label htmlFor="report-to" className="field-label">
                  To
                </label>
                <input
                  id="report-to"
                  name="to"
                  type="date"
                  className="field-input"
                  defaultValue={range.to}
                  required
                />
              </div>
            </div>
            <button type="submit" className="btn-primary !w-auto">
              Download activity PDF
            </button>
          </form>
        </section>
      </div>

      <section className="card mt-5 p-6">
        <h2 className="text-sm font-semibold text-slate-900">Medical safety</h2>
        <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-500">
          BMI is calculated as weight (kg) divided by height squared (m²) and is
          presented as a descriptive tracking value. Reports never label a
          measurement as a diagnosis, risk category, alert or treatment
          eligibility decision.
        </p>
      </section>
    </>
  );
}

export default function ReportsPage({
  params,
}: {
  params: Promise<{ clinicSlug: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}
