import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Footprints,
  MapPin,
  Stethoscope,
} from "lucide-react";
import { PortalNav } from "@/components/portal/portal-nav";
import { loadPatientPageContext } from "@/lib/auth/patient-guards";
import { clinicDateOnly } from "@/modules/portal/daily";
import { portalContextFromAuth } from "@/modules/portal/service";
import {
  listPortalAppointments,
  type PortalAppointment,
} from "@/modules/appointments/service";

export const metadata: Metadata = {
  title: "My plan",
  robots: { index: false, follow: false },
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function firstString(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function isValidMonth(value: string): boolean {
  return /^\d{4}-\d{2}$/.test(value);
}

function isValidDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** Monday-first grid for a YYYY-MM month: 6 rows of 7 cells, null = padding. */
function monthGrid(month: string): Array<string | null> {
  const [year, monthIndex] = month.split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(year, monthIndex - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();
  const weekday = (first.getUTCDay() + 6) % 7;
  const cells: Array<string | null> = Array.from({ length: weekday }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(
      `${year}-${String(monthIndex).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    );
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

function shiftMonth(month: string, delta: number): string {
  const [year, monthIndex] = month.split("-").map(Number) as [number, number];
  const shifted = new Date(Date.UTC(year, monthIndex - 1 + delta, 1));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(month: string): string {
  const [year, monthIndex] = month.split("-").map(Number) as [number, number];
  return new Intl.DateTimeFormat("en-MY", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthIndex - 1, 1)));
}

function dayLabel(dateOnly: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${dateOnly}T00:00:00.000Z`));
}

function AppointmentRow({ appointment }: { appointment: PortalAppointment }) {
  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-900">{appointment.typeLabel}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {appointment.timeLabel}
          </span>
          {appointment.place ? (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              {appointment.place}
            </span>
          ) : null}
          {appointment.doctorName ? (
            <span className="inline-flex items-center gap-1">
              <Stethoscope className="h-3 w-3" aria-hidden="true" />
              {appointment.doctorName}
            </span>
          ) : null}
        </p>
        {appointment.reason ? (
          <p className="mt-1 text-[11px] text-slate-600">{appointment.reason}</p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
            appointment.status === "CANCELLED"
              ? "bg-rose-50 text-rose-700"
              : appointment.status === "COMPLETED"
                ? "bg-slate-100 text-slate-600"
                : "bg-emerald-50 text-emerald-800"
          }`}
        >
          {appointment.statusLabel}
        </span>
        <Link
          href={`/portal/plan/${appointment.id}`}
          className="inline-flex min-h-11 items-center text-[11px] font-semibold text-brand-700 underline underline-offset-4"
        >
          Details
        </Link>
      </div>
    </li>
  );
}

async function PlanContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await loadPatientPageContext();
  const ctx = portalContextFromAuth(auth);
  const params = await searchParams;

  const now = new Date();
  const today = clinicDateOnly(now, ctx.clinicTimezone);
  const monthParam = firstString(params.month);
  const month = isValidMonth(monthParam) ? monthParam : today.slice(0, 7);
  const dayParam = firstString(params.day);
  const selectedDay = isValidDay(dayParam) ? dayParam : null;

  const appointments = await listPortalAppointments(ctx, now);
  const byDay = new Map<string, PortalAppointment[]>();
  for (const appointment of appointments) {
    const list = byDay.get(appointment.dateOnly) ?? [];
    list.push(appointment);
    byDay.set(appointment.dateOnly, list);
  }

  const cells = monthGrid(month);
  const selected = selectedDay ? (byDay.get(selectedDay) ?? []) : [];
  const upcoming = appointments.filter((a) => a.isUpcoming).slice(0, 6);
  const past = appointments
    .filter((a) => !a.isUpcoming)
    .reverse()
    .slice(0, 6);

  return (
    <div>
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="portal-hello text-2xl font-semibold tracking-tight text-slate-900">
            My plan
          </h1>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Your clinic books and changes appointments — here you always see the real
            record, in local clinic time.
          </p>
        </div>
      </header>

      <PortalNav active="plan" />

      <div className="mt-4 grid grid-cols-2 gap-1 rounded-full border border-slate-200 bg-white/80 p-1 text-xs font-semibold">
        <span className="flex min-h-10 items-center justify-center rounded-full bg-brand-50 text-brand-800">
          Appointments
        </span>
        <Link
          href="/portal/activities"
          className="flex min-h-10 items-center justify-center gap-1.5 rounded-full text-slate-500"
        >
          <Footprints className="h-3.5 w-3.5" aria-hidden="true" /> Activities
        </Link>
      </div>

      <section className="card mt-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            href={`/portal/plan?month=${shiftMonth(month, -1)}`}
            aria-label="Previous month"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <p className="text-sm font-semibold text-slate-900">{monthLabel(month)}</p>
          <Link
            href={`/portal/plan?month=${shiftMonth(month, 1)}`}
            aria-label="Next month"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-3 grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((label) => (
            <span
              key={label}
              className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase"
            >
              {label}
            </span>
          ))}
          {cells.map((dateOnly, index) => {
            if (!dateOnly) {
              return <span key={`pad-${index}`} aria-hidden="true" />;
            }
            const dayAppointments = byDay.get(dateOnly) ?? [];
            const hasAppointment = dayAppointments.length > 0;
            const isToday = dateOnly === today;
            const isSelected = dateOnly === selectedDay;
            return (
              <Link
                key={dateOnly}
                href={`/portal/plan?month=${month}&day=${dateOnly}`}
                aria-label={`${dateOnly}${hasAppointment ? ", appointment" : ""}`}
                aria-current={isSelected ? "date" : undefined}
                className={`relative flex min-h-11 flex-col items-center justify-center rounded-xl text-xs font-medium transition ${
                  isSelected
                    ? "bg-brand-600 text-white shadow-sm"
                    : isToday
                      ? "bg-brand-50 text-brand-800"
                      : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                {Number(dateOnly.slice(8))}
                {hasAppointment ? (
                  <span
                    className={`absolute bottom-1 h-1.5 w-1.5 rounded-full ${
                      isSelected ? "bg-white" : "bg-brand-500"
                    }`}
                    aria-hidden="true"
                  />
                ) : null}
              </Link>
            );
          })}
        </div>
      </section>

      {selectedDay ? (
        <section className="card mt-4 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <CalendarDays className="h-4 w-4 text-brand-600" aria-hidden="true" />
            {dayLabel(selectedDay)}
          </h2>
          {selected.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">Nothing scheduled that day.</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100">
              {selected.map((appointment) => (
                <AppointmentRow key={appointment.id} appointment={appointment} />
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section className="card mt-4 p-5">
        <h2 className="text-sm font-semibold text-slate-900">Upcoming</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          Only confirmed appointment records appear here. A follow-up recommendation from
          your doctor is not a booking.
        </p>
        {upcoming.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
            No upcoming appointments. Contact your clinic if you need one.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {upcoming.map((appointment) => (
              <AppointmentRow key={appointment.id} appointment={appointment} />
            ))}
          </ul>
        )}
      </section>

      {past.length > 0 ? (
        <section className="card mt-4 p-5">
          <h2 className="text-sm font-semibold text-slate-900">Previous</h2>
          <ul className="mt-2 divide-y divide-slate-100">
            {past.map((appointment) => (
              <AppointmentRow key={appointment.id} appointment={appointment} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export default function PlanPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-32 rounded bg-slate-200/70" />
          <div className="h-80 rounded-2xl bg-slate-100" />
        </div>
      }
    >
      <PlanContent searchParams={searchParams} />
    </Suspense>
  );
}
