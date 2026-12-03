"use client";

import { useRouter } from "next/navigation";
import type { KeyboardEvent } from "react";
import { QUIET_STREAK_LABELS } from "@/modules/portal/daily";
import type { DailyReportRow } from "@/modules/daily-report/service";

const STATUS_STYLES: Record<DailyReportRow["status"], string> = {
  reported_today: "bg-emerald-50 text-emerald-700",
  recent: "bg-slate-100 text-slate-600",
  quiet_3d: "bg-amber-50 text-amber-700",
  long_gap_14d: "bg-rose-50 text-rose-700",
};

function formatDate(date: string | null): string {
  if (!date) {
    return "Never";
  }
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00.000Z`));
}

function formatNumber(value: number | null, suffix = ""): string {
  return value === null ? "—" : `${value}${suffix}`;
}

function formatDelta(value: number | null): string {
  if (value === null) {
    return "—";
  }
  return `${value > 0 ? "+" : ""}${value.toFixed(2)} kg`;
}

function SourceBadge({ source }: { source: DailyReportRow["source"] }) {
  if (!source) {
    return <span className="text-xs text-slate-400">—</span>;
  }
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
        source === "PATIENT_SELF"
          ? "bg-brand-50 text-brand-700"
          : "bg-slate-100 text-slate-600"
      }`}
    >
      {source === "PATIENT_SELF" ? "Patient self" : "Staff"}
    </span>
  );
}

export function DailyReportTable({
  rows,
  clinicSlug,
}: {
  rows: DailyReportRow[];
  clinicSlug: string;
}) {
  const router = useRouter();

  if (rows.length === 0) {
    return (
      <div className="px-5 py-12 text-center text-xs text-slate-500">
        No patient portal accounts yet. Accounts are created after a patient
        submits a registration form.
      </div>
    );
  }

  function openProgress(patientId: string) {
    router.push(`/c/${clinicSlug}/patients/${patientId}?tab=progress`);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTableRowElement>, patientId: string) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openProgress(patientId);
    }
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            <th className="px-4 py-2.5 font-semibold">Patient</th>
            <th className="px-4 py-2.5 font-semibold">Last report</th>
            <th className="px-4 py-2.5 font-semibold">Today</th>
            <th className="px-4 py-2.5 font-semibold">Δ vs last week</th>
            <th className="px-4 py-2.5 font-semibold">Source</th>
            <th className="px-4 py-2.5 font-semibold">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr
              key={row.patientId}
              role="link"
              tabIndex={0}
              aria-label={`Open progress for ${row.patientName}`}
              onClick={() => openProgress(row.patientId)}
              onKeyDown={(event) => onKeyDown(event, row.patientId)}
              className="cursor-pointer transition hover:bg-slate-50/80 focus:bg-slate-50 focus:outline-none"
            >
              <td className="px-4 py-3">
                <span className="block font-mono text-[10px] text-slate-500">
                  {row.patientCode}
                </span>
                <span className="block font-medium text-slate-900">
                  {row.patientName}
                </span>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                {formatDate(row.lastReportDate)}
                <span className="block text-[10px] text-slate-400">
                  {row.daysSinceLastReport === null
                    ? "no update yet"
                    : row.daysSinceLastReport === 0
                      ? "today"
                      : `${row.daysSinceLastReport}d ago`}
                </span>
              </td>
              <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                {formatNumber(row.todayWeightKg, " kg")}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <span
                  className={
                    row.deltaVsLastWeekKg !== null &&
                    row.deltaVsLastWeekKg < 0
                      ? "font-semibold text-emerald-700"
                      : "text-slate-700"
                  }
                >
                  {formatDelta(row.deltaVsLastWeekKg)}
                </span>
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <SourceBadge source={row.source} />
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <span
                  className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${STATUS_STYLES[row.status]}`}
                >
                  {QUIET_STREAK_LABELS[row.status]}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
