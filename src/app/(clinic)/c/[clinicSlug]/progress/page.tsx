import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { MeasurementForm } from "@/components/progress/measurement-form";
import { loadTenantContext } from "@/lib/auth/page-context";
import { listPatients } from "@/modules/patients/service";
import {
  canRecordMeasurement,
  canViewProgress,
  listRecentMeasurements,
  type RecentMeasurementRow,
} from "@/modules/progress/service";

export const metadata: Metadata = { title: "Progress monitoring" };

function formatDate(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeZone: timezone,
  }).format(date);
}

function formatValue(value: number | null, unit: string): string {
  return value === null ? "—" : `${value} ${unit}`;
}

function todayInTimezone(timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: timezone,
  }).format(new Date());
}

function RecentTable({
  rows,
  clinicSlug,
  timezone,
}: {
  rows: RecentMeasurementRow[];
  clinicSlug: string;
  timezone: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            <th className="px-4 py-2.5 font-semibold">Date</th>
            <th className="px-4 py-2.5 font-semibold">Patient</th>
            <th className="px-4 py-2.5 font-semibold">Weight</th>
            <th className="px-4 py-2.5 font-semibold">Height</th>
            <th className="px-4 py-2.5 font-semibold">Waist</th>
            <th className="px-4 py-2.5 font-semibold">Blood pressure</th>
            <th className="px-4 py-2.5 font-semibold">BMI</th>
            <th className="px-4 py-2.5 font-semibold">Recorded by</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.id} className="align-top text-slate-700">
              <td className="whitespace-nowrap px-4 py-3">
                {formatDate(row.measuredAt, timezone)}
              </td>
              <td className="px-4 py-3">
                <Link
                  href={`/c/${clinicSlug}/patients/${row.patientId}?tab=progress`}
                  className="font-semibold text-brand-700 hover:text-brand-800"
                >
                  {row.patientName}
                </Link>
                <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                  {row.patientCode}
                </p>
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                {formatValue(row.weightKg, "kg")}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                {formatValue(row.heightCm, "cm")}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                {formatValue(row.waistCm, "cm")}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                {row.systolic === null || row.diastolic === null
                  ? "—"
                  : `${row.systolic}/${row.diastolic} mmHg`}
              </td>
              <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                {row.bmiDisplay === null ? "—" : row.bmiDisplay.toFixed(2)}
              </td>
              <td className="whitespace-nowrap px-4 py-3">{row.recordedByName}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Content({ params }: { params: Promise<{ clinicSlug: string }> }) {
  const { clinicSlug } = await params;
  const result = await loadTenantContext(clinicSlug);
  if (!result.ok) {
    return <TenantAccessError error={result.error} />;
  }

  const { ctx } = result;
  if (!canViewProgress(ctx)) {
    return (
      <>
        <PageHeader
          eyebrow={ctx.clinicName}
          title="Progress monitoring"
          description="Weight, height, waist and blood pressure history across the clinic."
        />
        <section className="card mt-6 p-6">
          <p className="text-xs leading-5 text-slate-500">
            Your role does not have access to progress measurements.
          </p>
        </section>
      </>
    );
  }

  const recent = await listRecentMeasurements(ctx, 30);
  const patientCount = new Set(recent.map((row) => row.patientId)).size;
  const canRecord = canRecordMeasurement(ctx);
  const patients = canRecord
    ? await listPatients(ctx, {
        q: "",
        status: "",
        archived: "active",
        page: 1,
        pageSize: 50,
        sort: "name",
        dir: "asc",
      })
    : null;

  return (
    <>
      <PageHeader
        eyebrow={ctx.clinicName}
        title="Progress monitoring"
        description="Recent measurements recorded across the clinic. Open a patient's Progress tab to record a new visit, view the full history and download a PDF."
        actions={
          <Link href={`/c/${ctx.clinicSlug}/patients`} className="btn-secondary">
            Patient directory
          </Link>
        }
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <section className="card p-5">
          <p className="text-xs text-slate-500">Recent measurements</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{recent.length}</p>
          <p className="mt-1 text-[11px] text-slate-500">Newest 30 clinic-wide</p>
        </section>
        <section className="card p-5">
          <p className="text-xs text-slate-500">Patients in this list</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{patientCount}</p>
          <p className="mt-1 text-[11px] text-slate-500">Each links to their trend</p>
        </section>
        <section className="card p-5">
          <p className="text-xs text-slate-500">Recording access</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {canRecord ? "You can record measurements" : "View only"}
          </p>
          <p className="mt-1 text-[11px] leading-5 text-slate-500">
            Owner, administrator, doctor and nurse roles record; measurements are
            append-only and never overwritten.
          </p>
        </section>
      </div>

      {patients ? (
        <div className="mt-5">
          <MeasurementForm
            clinicSlug={ctx.clinicSlug}
            patientId=""
            defaultMeasuredAt={todayInTimezone(ctx.clinicTimezone)}
            patientOptions={patients.rows.map((patient) => ({
              id: patient.id,
              patientCode: patient.patientCode,
              fullName: patient.fullName,
            }))}
          />
        </div>
      ) : null}

      <section className="card mt-5 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Recent measurements</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              BMI is calculated server-side as kg/m² and shown for tracking only.
              It is not a diagnosis or treatment recommendation.
            </p>
          </div>
          {canRecord ? (
            <Link
              href={`/c/${ctx.clinicSlug}/patients`}
              className="btn-secondary !px-3 !py-2 text-xs"
            >
              Choose a patient to record
            </Link>
          ) : null}
        </div>
        {recent.length === 0 ? (
          <div className="px-5 py-12 text-center text-xs leading-5 text-slate-500">
            No measurements recorded yet. Open a patient record and use the
            Progress tab to record the first measurement.
          </div>
        ) : (
          <RecentTable
            rows={recent}
            clinicSlug={ctx.clinicSlug}
            timezone={ctx.clinicTimezone}
          />
        )}
      </section>
    </>
  );
}

export default function ProgressPage({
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
