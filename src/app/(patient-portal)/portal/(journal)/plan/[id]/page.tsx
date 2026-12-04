import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, Clock, MapPin, Stethoscope } from "lucide-react";
import { loadPatientPageContext } from "@/lib/auth/patient-guards";
import { portalContextFromAuth } from "@/modules/portal/service";
import { getPortalAppointment } from "@/modules/appointments/service";

export const metadata: Metadata = {
  title: "Appointment",
  robots: { index: false, follow: false },
};

function dayLabel(dateOnly: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${dateOnly}T00:00:00.000Z`));
}

export default async function AppointmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await loadPatientPageContext();
  const ctx = portalContextFromAuth(auth);
  const { id } = await params;

  const appointment = await getPortalAppointment(ctx, id);
  if (!appointment) {
    notFound();
  }

  return (
    <div>
      <Link
        href="/portal/plan"
        className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-brand-700"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to my plan
      </Link>

      <header className="mt-3">
        <p className="text-[10px] font-semibold tracking-wide text-brand-700 uppercase">
          {appointment.statusLabel}
        </p>
        <h1 className="portal-hello mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          {appointment.typeLabel}
        </h1>
      </header>

      <section className="card mt-4 p-5">
        <dl className="space-y-3 text-sm">
          <div className="flex items-start gap-3">
            <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
            <div>
              <dt className="text-xs text-slate-500">Date</dt>
              <dd className="font-medium text-slate-900">{dayLabel(appointment.dateOnly)}</dd>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
            <div>
              <dt className="text-xs text-slate-500">Time</dt>
              <dd className="font-medium text-slate-900">{appointment.timeLabel}</dd>
            </div>
          </div>
          {appointment.place ? (
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
              <div>
                <dt className="text-xs text-slate-500">Where</dt>
                <dd className="font-medium text-slate-900">{appointment.place}</dd>
              </div>
            </div>
          ) : null}
          {appointment.doctorName ? (
            <div className="flex items-start gap-3">
              <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
              <div>
                <dt className="text-xs text-slate-500">Doctor</dt>
                <dd className="font-medium text-slate-900">{appointment.doctorName}</dd>
              </div>
            </div>
          ) : null}
          {appointment.reason ? (
            <div>
              <dt className="text-xs text-slate-500">Reason</dt>
              <dd className="mt-0.5 text-slate-900">{appointment.reason}</dd>
            </div>
          ) : null}
        </dl>

        <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50/60 px-3.5 py-3 text-xs leading-5 text-slate-500">
          Only your clinic can change or cancel this appointment. Call them directly if you
          need a different time — the portal never edits the clinic record.
        </p>
      </section>
    </div>
  );
}
