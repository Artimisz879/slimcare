import Link from "next/link";
import type { ConsultationListRow } from "@/modules/consultations/service";

function formatDateTime(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  }).format(date);
}

function StatusBadge({ status }: { status: string }) {
  const className =
    status === "AMENDED"
      ? "bg-amber-50 text-amber-700"
      : status === "DRAFT"
        ? "bg-slate-100 text-slate-600"
        : "bg-emerald-50 text-emerald-700";
  const label =
    status === "AMENDED"
      ? "Amendment"
      : status === "DRAFT"
        ? "Draft"
        : "Finalised";
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${className}`}
    >
      {label}
    </span>
  );
}

export function ConsultationList({
  rows,
  clinicSlug,
  timezone,
  showPatient = true,
}: {
  rows: ConsultationListRow[];
  clinicSlug: string;
  timezone: string;
  showPatient?: boolean;
}) {
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500">
        No consultations recorded yet.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-100 text-sm">
        <thead className="bg-slate-50 text-left text-[10px] font-semibold text-slate-500 uppercase">
          <tr>
            {showPatient ? (
              <th className="px-4 py-2.5">Patient</th>
            ) : null}
            <th className="px-4 py-2.5">Consultation date</th>
            <th className="px-4 py-2.5">Doctor</th>
            <th className="px-4 py-2.5">Status</th>
            <th className="px-4 py-2.5">Revision</th>
            <th className="px-4 py-2.5 text-right">Record</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.id}>
              {showPatient ? (
                <td className="px-4 py-3">
                  <Link
                    href={`/c/${clinicSlug}/patients/${row.patientId}?tab=consultations`}
                    className="font-medium text-slate-900 hover:text-brand-700"
                  >
                    {row.patientName}
                  </Link>
                  <p className="font-mono text-[11px] text-slate-500">
                    {row.patientCode}
                  </p>
                </td>
              ) : null}
              <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                {formatDateTime(row.consultationDate, timezone)}
              </td>
              <td className="px-4 py-3 text-slate-700">{row.doctorName}</td>
              <td className="px-4 py-3">
                <StatusBadge status={row.status} />
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                v{row.version}
                {row.amendedFromId ? (
                  <span className="ml-1 text-[11px] text-slate-400">
                    of original
                  </span>
                ) : null}
              </td>
              <td className="px-4 py-3 text-right">
                <Link
                  href={`/c/${clinicSlug}/consultations?view=${row.id}`}
                  className="text-xs font-semibold text-brand-700 hover:text-brand-800"
                >
                  Read
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
