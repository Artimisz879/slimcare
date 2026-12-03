import Link from "next/link";
import type { TenantContext } from "@/lib/auth/guards";
import {
  canExportReports,
  canRecordMeasurement,
  canViewProgress,
  listPatientMeasurements,
  type MeasurementPoint,
} from "@/modules/progress/service";
import { MeasurementForm } from "./measurement-form";
import { ProgressCharts } from "./progress-charts";

function formatDate(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeZone: timezone,
  }).format(date);
}

function todayInTimezone(timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: timezone,
  }).format(new Date());
}

function value(value: number | null, unit: string): string {
  return value === null ? "—" : `${value} ${unit}`;
}

function MeasurementRows({
  rows,
  timezone,
}: {
  rows: MeasurementPoint[];
  timezone: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            <th className="px-3 py-2 font-semibold">Date</th>
            <th className="px-3 py-2 font-semibold">Weight</th>
            <th className="px-3 py-2 font-semibold">Height</th>
            <th className="px-3 py-2 font-semibold">Waist</th>
            <th className="px-3 py-2 font-semibold">Blood pressure</th>
            <th className="px-3 py-2 font-semibold">BMI</th>
            <th className="px-3 py-2 font-semibold">Recorded by</th>
            <th className="px-3 py-2 font-semibold">Note</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.id} className="align-top text-slate-700">
              <td className="whitespace-nowrap px-3 py-2.5">
                {formatDate(row.measuredAt, timezone)}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5">{value(row.weightKg, "kg")}</td>
              <td className="whitespace-nowrap px-3 py-2.5">{value(row.heightCm, "cm")}</td>
              <td className="whitespace-nowrap px-3 py-2.5">{value(row.waistCm, "cm")}</td>
              <td className="whitespace-nowrap px-3 py-2.5">
                {row.systolic === null || row.diastolic === null
                  ? "—"
                  : `${row.systolic}/${row.diastolic} mmHg`}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-900">
                {row.bmiDisplay === null ? "—" : row.bmiDisplay.toFixed(2)}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5">{row.recordedByName}</td>
              <td className="px-3 py-2.5 text-slate-500">{row.note ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export async function ProgressTab({
  ctx,
  patientId,
}: {
  ctx: TenantContext;
  patientId: string;
}) {
  if (!canViewProgress(ctx)) {
    return (
      <section className="card p-6">
        <h2 className="text-sm font-semibold text-slate-900">Progress monitoring</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          Your role does not have access to progress measurements.
        </p>
      </section>
    );
  }

  const measurements = await listPatientMeasurements(ctx, patientId);
  const canRecord = canRecordMeasurement(ctx);
  const canExport = canExportReports(ctx);
  const chartPoints = measurements.map((point) => ({
    id: point.id,
    measuredAt: point.measuredAt.toISOString(),
    weightKg: point.weightKg,
    bmi: point.bmiDisplay,
  }));

  return (
    <div className="space-y-5">
      <section className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Progress monitoring</h2>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-500">
              {measurements.length} measurement{measurements.length === 1 ? "" : "s"} recorded.
              Rows are historical and append-only: a new visit adds a new row and
              earlier values are never overwritten. BMI is a calculated display
              value and is not a diagnosis, alert or treatment eligibility rule.
            </p>
          </div>
          {canExport ? (
            <Link
              href={`/c/${ctx.clinicSlug}/reports/download?type=patient&patientId=${patientId}`}
              className="btn-secondary !px-3 !py-2 text-xs"
              prefetch={false}
            >
              Download PDF report
            </Link>
          ) : null}
        </div>
      </section>

      {canRecord ? (
        <MeasurementForm
          clinicSlug={ctx.clinicSlug}
          patientId={patientId}
          defaultMeasuredAt={todayInTimezone(ctx.clinicTimezone)}
        />
      ) : (
        <section className="card p-5">
          <p className="text-xs leading-5 text-slate-500">
            Your role can view measurements but cannot record them.
          </p>
        </section>
      )}

      <ProgressCharts points={chartPoints} />

      <section className="card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Measurement history</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Newest first. Values are shown exactly as recorded; BMI is derived from
            weight and height.
          </p>
        </div>
        {measurements.length === 0 ? (
          <div className="px-5 py-12 text-center text-xs text-slate-500">
            No measurements recorded yet. Record the first visit above.
          </div>
        ) : (
          <MeasurementRows
            rows={[...measurements].reverse()}
            timezone={ctx.clinicTimezone}
          />
        )}
      </section>
    </div>
  );
}
