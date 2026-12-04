import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  CalendarDays,
  ChevronRight,
  Clock,
  Flame,
  MapPin,
  Quote,
  Stethoscope,
  Target,
  TrendingUp,
} from "lucide-react";
import type { PortalMeasurement } from "@/modules/portal/service";
import type { PortalAppointment } from "@/modules/appointments/service";
import { formatDate, formatNumber } from "./format";

/**
 * Patient dashboard cards. Server components only — every value comes from a
 * real record. Nothing here fabricates a sample weight, streak or appointment.
 */

export function WeightHero({
  latest,
  previous,
  goalWeightKg,
  startWeightKg,
  quietLabel,
  timezone,
}: {
  latest: PortalMeasurement | null;
  previous: PortalMeasurement | null;
  goalWeightKg: number | null;
  startWeightKg: number | null;
  quietLabel: string;
  timezone: string;
}) {
  if (!latest || latest.weightKg === null) {
    return (
      <section className="card portal-weight-card relative isolate overflow-hidden p-5 sm:p-6">
        <span
          aria-hidden="true"
          className="portal-petal right-[-18px] top-[-24px] h-28 w-28 rotate-[24deg]"
        />
        <div className="relative z-10 max-w-md">
          <p className="text-[10px] font-semibold tracking-[0.16em] text-brand-700 uppercase">
            Your wellness journey
          </p>
          <h2 className="portal-hello mt-2 text-2xl font-semibold leading-tight text-slate-900 sm:text-3xl">
            A fresh start begins with one small step.
          </h2>
          <p className="mt-2 max-w-sm text-sm leading-6 text-slate-600">
            Add your first weight check-in to see your personal progress take shape.
          </p>
          <a href="#daily-update" className="btn-primary mt-5 inline-flex w-auto px-5">
            Add today&apos;s check-in
          </a>
        </div>
      </section>
    );
  }

  const weight = latest.weightKg;
  const delta =
    previous?.weightKg !== null && previous?.weightKg !== undefined
      ? weight - previous.weightKg
      : null;
  const down = delta !== null && delta < -0.05;
  const up = delta !== null && delta > 0.05;
  const Arrow = down ? ArrowDownRight : ArrowUpRight;

  const percent =
    goalWeightKg !== null && startWeightKg !== null && startWeightKg !== goalWeightKg
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              ((startWeightKg - weight) / (startWeightKg - goalWeightKg)) * 100,
            ),
          ),
        )
      : null;

  const ring = 2 * Math.PI * 43;
  const ringOffset = percent === null ? ring : ring * (1 - percent / 100);

  return (
    <section className="card portal-weight-card relative isolate overflow-hidden p-5 sm:p-6">
      <span
        aria-hidden="true"
        className="portal-petal right-[-22px] top-[-28px] h-32 w-32 rotate-[24deg]"
      />
      <div className="relative z-10 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:gap-6">
        <div className="min-w-0">
          <span className="inline-flex items-center rounded-full border border-brand-100 bg-white/75 px-3 py-1 text-[9px] font-semibold tracking-[0.14em] text-brand-800 uppercase">
            Your weight journey
          </span>
          <p className="mt-4 text-[10px] font-semibold tracking-[0.14em] text-slate-500 uppercase">
            Latest recorded weight
          </p>
          <p className="mt-1 flex items-baseline gap-1.5">
            <span className="portal-hello text-[3.1rem] leading-none font-semibold tracking-tight text-slate-900 sm:text-[3.6rem]">
              {weight.toFixed(1)}
            </span>
            <span className="text-sm font-semibold text-slate-500">kg</span>
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {delta !== null ? (
              <span
                className={
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold " +
                  (down
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : up
                      ? "border-slate-200 bg-white/80 text-slate-700"
                      : "border-brand-100 bg-white/80 text-slate-600")
                }
              >
                <Arrow className="h-3 w-3" aria-hidden="true" />
                {delta > 0 ? "+" : ""}
                {delta.toFixed(2)} kg
              </span>
            ) : null}
            <span className="text-[11px] text-slate-600">
              {formatDate(latest.measuredAt, timezone)}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            {latest.source === "PATIENT_SELF" ? "Your check-in" : "Recorded by your clinic"}
            {" · "}
            {quietLabel}
          </p>
        </div>

        <div
          className="relative h-[108px] w-[108px] shrink-0 sm:h-[132px] sm:w-[132px]"
          role="img"
          aria-label={
            percent === null
              ? "Goal progress is not available yet"
              : percent + "% of your personal goal progress"
          }
        >
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <defs>
              <linearGradient id="weight-goal-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#d97f7c" />
                <stop offset="100%" stopColor="#a93f58" />
              </linearGradient>
            </defs>
            <circle
              cx="50"
              cy="50"
              r="43"
              fill="none"
              stroke="var(--color-brand-100)"
              strokeWidth="8"
            />
            {percent !== null ? (
              <circle
                cx="50"
                cy="50"
                r="43"
                fill="none"
                stroke="url(#weight-goal-gradient)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ring}
                strokeDashoffset={ringOffset}
                className="transition-[stroke-dashoffset] duration-700"
              />
            ) : null}
          </svg>
          <span className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              {percent === null ? "—" : percent + "%"}
            </span>
            <span className="mt-0.5 text-[9px] font-semibold tracking-[0.12em] text-slate-500 uppercase">
              of goal
            </span>
          </span>
        </div>
      </div>

      <div className="relative z-10 mt-5 grid grid-cols-2 gap-2 border-t border-[#efdcd5] pt-4">
        <div className="rounded-2xl border border-white/80 bg-white/65 px-3 py-3">
          <p className="text-[9px] font-semibold tracking-[0.13em] text-slate-500 uppercase">
            Starting weight
          </p>
          <p className="mt-1 text-sm font-semibold text-slate-800">
            {startWeightKg === null ? "—" : startWeightKg.toFixed(1) + " kg"}
          </p>
        </div>
        <div className="rounded-2xl border border-white/80 bg-white/65 px-3 py-3">
          <p className="text-[9px] font-semibold tracking-[0.13em] text-slate-500 uppercase">
            Personal goal
          </p>
          <p className="mt-1 text-sm font-semibold text-brand-800">
            {goalWeightKg === null ? "Not set" : goalWeightKg.toFixed(1) + " kg"}
          </p>
        </div>
      </div>
    </section>
  );
}

export function NextAppointmentCard({
  appointment,
  timezone,
}: {
  appointment: PortalAppointment | null;
  timezone: string;
}) {
  if (!appointment) {
    return (
      <section className="card p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
            <CalendarDays className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
              Next appointment
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              Nothing booked yet
            </p>
            <p className="mt-0.5 text-[11px] leading-4 text-slate-500">
              Your clinic books appointments. Call them if you need a date.
            </p>
          </div>
          <Link
            href="/portal/plan"
            className="inline-flex min-h-11 items-center text-[11px] font-semibold text-brand-700"
          >
            My plan <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </section>
    );
  }

  const day = Number(
    new Intl.DateTimeFormat("en-GB", { day: "numeric", timeZone: timezone }).format(
      appointment.startsAt,
    ),
  );
  const month = new Intl.DateTimeFormat("en-MY", {
    month: "short",
    timeZone: timezone,
  }).format(appointment.startsAt);

  return (
    <section className="card portal-next p-4">
      <div className="flex items-start gap-3">
        <span
          className="flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-600 text-white"
          aria-hidden="true"
        >
          <span className="text-lg leading-none font-semibold">{day}</span>
          <span className="text-[9px] font-semibold tracking-wide uppercase">{month}</span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
            Next appointment · {appointment.statusLabel}
          </p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {appointment.typeLabel}
          </p>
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
        <Link
          href={`/portal/plan/${appointment.id}`}
          className="inline-flex min-h-11 items-center text-[11px] font-semibold text-brand-700"
        >
          Details <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

export function WeeklyDeltaCard({
  deltaKg,
  thisWeekKg,
  lastWeekKg,
}: {
  deltaKg: number | null;
  thisWeekKg: number | null;
  lastWeekKg: number | null;
}) {
  const down = deltaKg !== null && deltaKg < 0;
  const up = deltaKg !== null && deltaKg > 0;
  const Arrow = down ? ArrowDownRight : ArrowUpRight;
  return (
    <section className="card portal-stat-card portal-stat-card--trend flex h-full flex-col p-4 sm:p-5">
      <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
        This week
      </p>
      {deltaKg === null ? (
        <>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            Not enough weeks yet
          </p>
          <p className="mt-0.5 text-[10px] leading-4 text-slate-500">
            Keep logging. A full week on both sides makes this honest.
          </p>
        </>
      ) : (
        <>
          <p
            className={`mt-1 flex items-baseline gap-1 text-lg font-semibold ${
              down ? "text-emerald-700" : up ? "text-slate-900" : "text-slate-700"
            }`}
          >
            <Arrow className="h-4 w-4" aria-hidden="true" />
            {deltaKg > 0 ? "+" : ""}
            {deltaKg.toFixed(2)} kg
          </p>
          <p className="mt-0.5 text-[10px] leading-4 text-slate-500">
            daily average
            {thisWeekKg !== null && lastWeekKg !== null
              ? ` · ${lastWeekKg.toFixed(1)} → ${thisWeekKg.toFixed(1)} kg`
              : ""}
          </p>
        </>
      )}
    </section>
  );
}

export function StreakCard({ streakDays }: { streakDays: number }) {
  return (
    <section className="card portal-stat-card portal-stat-card--streak relative flex h-full flex-col overflow-hidden p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
            Streak
          </p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            {streakDays}
            <span className="ml-1 text-sm font-medium text-slate-500">
              day{streakDays === 1 ? "" : "s"}
            </span>
          </p>
          <p className="mt-0.5 text-[10px] leading-4 text-slate-500">
            {streakDays > 0
              ? "Consecutive days reported."
              : "A fresh start today. No guilt, just one check-in."}
          </p>
        </div>
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
            streakDays > 0
              ? "bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm"
              : "bg-slate-100 text-slate-400"
          }`}
          aria-hidden="true"
        >
          <Flame className="h-5 w-5" fill={streakDays > 0 ? "currentColor" : "none"} />
        </span>
      </div>
    </section>
  );
}

export function JourneyCard({
  goal,
  hasGoal,
}: {
  goal: {
    startWeightKg: number | null;
    currentWeightKg: number | null;
    goalWeightKg: number | null;
    percent: number;
    toGoalKg: number | null;
    reached: boolean;
  };
  hasGoal: boolean;
}) {
  if (!hasGoal || goal.goalWeightKg === null) {
    return (
      <section className="card p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
            <Target className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900">Set your journey goal</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Add a personal goal weight in Profile and this bar will show how far you
              have come from your first recorded weight.
            </p>
            <Link
              href="/portal/profile"
              className="mt-2 inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-brand-700"
            >
              Set a goal <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="card portal-journey p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold tracking-wide text-brand-700 uppercase">
            Your journey
          </p>
          <h2 className="mt-1 text-sm font-semibold text-slate-900">
            {goal.reached
              ? "Goal reached — keep it steady"
              : goal.toGoalKg !== null
                ? `${goal.toGoalKg.toFixed(1)} kg to go`
                : "Building your journey"}
          </h2>
        </div>
        <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-semibold text-brand-700">
          {goal.percent}%
        </span>
      </div>

      <div className="mt-4">
        <div className="relative h-3 rounded-full bg-slate-100">
          <div
            className="portal-journey-bar absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-brand-400 to-brand-600 transition-[width] duration-700"
            style={{ width: `${goal.percent}%` }}
          />
          <span
            className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand-700 shadow"
            style={{ left: `${goal.percent}%` }}
            aria-hidden="true"
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
          <span>
            Start{" "}
            <span className="font-semibold text-slate-700">
              {goal.startWeightKg === null ? "—" : `${goal.startWeightKg} kg`}
            </span>
          </span>
          <span>
            Now{" "}
            <span className="font-semibold text-slate-900">
              {goal.currentWeightKg === null ? "—" : `${goal.currentWeightKg} kg`}
            </span>
          </span>
          <span>
            Goal{" "}
            <span className="font-semibold text-brand-700">{goal.goalWeightKg} kg</span>
          </span>
        </div>
      </div>
      <p className="mt-3 text-[11px] leading-5 text-slate-500">
        The bar is just your own numbers from your first recorded weight to your goal.
        It is not a treatment target or medical advice.
      </p>
    </section>
  );
}

export function MilestoneBadges({
  milestones,
  nextMilestone,
}: {
  milestones: Array<{
    key: string;
    label: string;
    earned: boolean;
    remainingLabel: string;
  }>;
  nextMilestone: {
    key: string;
    label: string;
    remainingLabel: string;
  } | null;
}) {
  return (
    <section className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Milestones</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Filled medals are earned. The next target is always shown from your own
            records.
          </p>
        </div>
        {nextMilestone ? (
          <p className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
            Next: {nextMilestone.remainingLabel}
          </p>
        ) : null}
      </div>
      <ul className="mt-4 grid grid-cols-3 gap-2">
        {milestones.map((milestone) => {
          const isStreak = milestone.key.startsWith("streak");
          const Icon = isStreak ? Flame : Award;
          return (
            <li
              key={milestone.key}
              className={`rounded-xl border px-2 py-3 text-center ${
                milestone.earned
                  ? "border-brand-200 bg-brand-50/70"
                  : "border-slate-200 bg-white"
              }`}
            >
              <span
                className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full ${
                  milestone.earned
                    ? "bg-brand-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-400"
                }`}
                aria-hidden="true"
              >
                <Icon className="h-4 w-4" fill={milestone.earned ? "currentColor" : "none"} />
              </span>
              <p
                className={`mt-2 text-[11px] font-semibold ${
                  milestone.earned ? "text-brand-900" : "text-slate-700"
                }`}
              >
                {milestone.label}
              </p>
              <p className="mt-0.5 text-[10px] leading-4 text-slate-500">
                {milestone.earned ? "Earned" : milestone.remainingLabel}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function DoctorNoteCard({
  note,
  timezone,
  compact = false,
}: {
  note: { text: string; doctorName: string; consultationDate: Date };
  timezone: string;
  compact?: boolean;
}) {
  return (
    <section className="card border-brand-100 bg-gradient-to-br from-brand-50/80 to-white p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
          <Quote className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-wide text-brand-700 uppercase">
            From your doctor
          </p>
          <blockquote
            className={`mt-1 text-slate-900 ${
              compact ? "text-xs leading-5" : "text-sm leading-6"
            }`}
          >
            “{note.text}”
          </blockquote>
          <p className="mt-2 text-[11px] text-slate-500">
            {note.doctorName} · {formatDate(note.consultationDate, timezone)}
          </p>
          <p className="mt-1 text-[10px] leading-4 text-slate-400">
            This is the latest note already saved in your consultation record. For new
            symptoms, contact the clinic directly.
          </p>
        </div>
      </div>
    </section>
  );
}

export function MeasurementHistory({
  rows,
  timezone,
}: {
  rows: PortalMeasurement[];
  timezone: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            <th className="px-3 py-2 font-semibold">Date</th>
            <th className="px-3 py-2 font-semibold">Weight</th>
            <th className="px-3 py-2 font-semibold">Waist</th>
            <th className="px-3 py-2 font-semibold">BP</th>
            <th className="px-3 py-2 font-semibold">Entry</th>
            <th className="px-3 py-2 font-semibold">Note</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.id} className="align-top text-slate-700">
              <td className="whitespace-nowrap px-3 py-2.5">
                {formatDate(row.measuredAt, timezone)}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-900">
                {formatNumber(row.weightKg, " kg")}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5">
                {formatNumber(row.waistCm, " cm")}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5">
                {row.systolic === null || row.diastolic === null
                  ? "—"
                  : `${row.systolic}/${row.diastolic}`}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5">
                {row.source === "PATIENT_SELF" ? "You" : "Clinic"}
              </td>
              <td className="px-3 py-2.5 text-slate-500">{row.note ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SectionHeading({
  icon: Icon,
  title,
  description,
  href,
  linkLabel,
}: {
  icon: typeof TrendingUp;
  title: string;
  description?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Icon className="h-4 w-4 text-brand-600" aria-hidden="true" />
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
        ) : null}
      </div>
      {href && linkLabel ? (
        <Link
          href={href}
          className="inline-flex min-h-11 shrink-0 items-center gap-1 text-xs font-semibold text-brand-700"
        >
          {linkLabel} <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}
