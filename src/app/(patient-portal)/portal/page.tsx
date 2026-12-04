import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Building2,
  ChevronRight,
  Flame,
  LogOut,
  Quote,
  Target,
  TrendingUp,
  User as UserIcon,
  Weight,
} from "lucide-react";
import { TodayActivityCard } from "@/components/portal/activity-cards";
import { PatientDailyUpdateForm } from "@/components/portal/patient-daily-update-form";
import { PatientGoalForm } from "@/components/portal/patient-goal-form";
import { PatientPasswordForm } from "@/components/portal/patient-password-form";
import { ProgressCharts } from "@/components/progress/progress-charts";
import { getPortalActivityOverview } from "@/modules/activities/service";
import { QUIET_STREAK_LABELS } from "@/modules/portal/daily";
import {
  getPortalClinicInfo,
  getPortalDashboard,
  getPortalMeasurements,
  getPortalProfile,
  portalContextFromAuth,
  type PortalMeasurement,
} from "@/modules/portal/service";
import { patientLogoutAction } from "@/modules/portal/actions";
import { loadPatientPageContext } from "@/lib/auth/patient-guards";

export const metadata: Metadata = {
  title: "My health portal",
  robots: { index: false, follow: false },
};

const TABS = [
  { key: "today", label: "Today", icon: Weight },
  { key: "progress", label: "My progress", icon: TrendingUp },
  { key: "clinic", label: "My clinic", icon: Building2 },
  { key: "profile", label: "Profile", icon: UserIcon },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function tabFrom(value: string | string[] | undefined): TabKey {
  const key = Array.isArray(value) ? value[0] : value;
  return TABS.some((tab) => tab.key === key) ? (key as TabKey) : "today";
}

function formatDate(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeZone: timezone,
  }).format(date);
}

function formatDateTime(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  }).format(date);
}

function formatNumber(value: number | null, suffix = ""): string {
  return value === null ? "—" : `${value}${suffix}`;
}

function optionsFor(raw: unknown): Array<{ value: string; label: string }> {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .map((item) => {
      if (
        item &&
        typeof item === "object" &&
        "value" in item &&
        "label" in item
      ) {
        return {
          value: String((item as { value: unknown }).value),
          label: String((item as { label: unknown }).label),
        };
      }
      return null;
    })
    .filter((item): item is { value: string; label: string } => item !== null);
}

function formatAnswer(value: unknown, options: unknown): string {
  if (value === undefined || value === null || value === "") {
    return "Not answered";
  }
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  const lookup = optionsFor(options);
  if (Array.isArray(value)) {
    return (
      value
        .map((item) => lookup.find((option) => option.value === String(item))?.label ?? String(item))
        .join(", ") || "Not answered"
    );
  }
  return lookup.find((option) => option.value === String(value))?.label ?? String(value);
}

function WeeklyDeltaCard({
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
    <section className="card p-4">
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
            vs last week
            {thisWeekKg !== null && lastWeekKg !== null
              ? ` · ${thisWeekKg.toFixed(1)} vs ${lastWeekKg.toFixed(1)} kg`
              : ""}
          </p>
        </>
      )}
    </section>
  );
}

function StreakCard({ streakDays }: { streakDays: number }) {
  return (
    <section className="card relative overflow-hidden p-4">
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
              ? "Consecutive days reported. Keep it gentle."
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
          <Flame
            className="h-5 w-5"
            fill={streakDays > 0 ? "currentColor" : "none"}
          />
        </span>
      </div>
    </section>
  );
}

function JourneyCard({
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
            <h2 className="text-sm font-semibold text-slate-900">
              Set your journey goal
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Add a personal goal weight in Profile and this bar will show how
              far you have come from your first recorded weight.
            </p>
            <Link
              href="/portal?tab=profile"
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-700"
            >
              Set a goal <ChevronRight className="h-3.5 w-3.5" />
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
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-brand-400 to-brand-600 transition-[width] duration-700"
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
              {goal.currentWeightKg === null
                ? "—"
                : `${goal.currentWeightKg} kg`}
            </span>
          </span>
          <span>
            Goal{" "}
            <span className="font-semibold text-brand-700">
              {goal.goalWeightKg} kg
            </span>
          </span>
        </div>
      </div>
      <p className="mt-3 text-[11px] leading-5 text-slate-500">
        The bar is just your own numbers from your first recorded weight to your
        goal. It is not a treatment target or medical advice.
      </p>
    </section>
  );
}

function MilestoneBadges({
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
            Filled medals are earned. The next target is always shown from your
            own records.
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
                <Icon
                  className="h-4 w-4"
                  fill={milestone.earned ? "currentColor" : "none"}
                />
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

function DoctorNoteCard({
  note,
  timezone,
  compact = false,
}: {
  note: {
    text: string;
    doctorName: string;
    consultationDate: Date;
  };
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
            {note.doctorName} ·{" "}
            {formatDate(note.consultationDate, timezone)}
          </p>
          <p className="mt-1 text-[10px] leading-4 text-slate-400">
            This is the latest note already saved in your consultation record.
            For new symptoms, contact the clinic directly.
          </p>
        </div>
      </div>
    </section>
  );
}

function MeasurementHistory({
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
            <th className="px-3 py-2 font-semibold">From</th>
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

async function PortalContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const tab = tabFrom(raw.tab);
  const auth = await loadPatientPageContext();
  const ctx = portalContextFromAuth(auth);

  // Tab-scoped loading. The progress query is shared, then the dashboard and
  // every Today card are derived from that same ascending list. The intake
  // answer join and clinic/appointment lookups are only loaded by the tabs that
  // actually render them, so My progress is a single query and Today does not
  // pay for the Profile tab.
  const needsClinic = tab === "today" || tab === "clinic";
  const [measurements, clinic, profile, activityOverview] = await Promise.all([
    getPortalMeasurements(ctx),
    needsClinic ? getPortalClinicInfo(ctx) : Promise.resolve(null),
    tab === "profile" ? getPortalProfile(ctx) : Promise.resolve(null),
    tab === "today" ? getPortalActivityOverview(ctx) : Promise.resolve(null),
  ]);
  const dashboard = await getPortalDashboard(ctx, new Date(), measurements);
  const motivation = dashboard.motivation;
  const goalWeightKg = profile?.goalWeightKg ?? ctx.goalWeightKg ?? null;

  const today = dashboard.today;
  const fallback = today ?? dashboard.lastMeasurement;
  const hasPatientToday = today?.source === "PATIENT_SELF";

  // Progress-reactive surface state, derived only from recorded data:
  // bloom = a live streak or a real weekly loss; quiet = the patient has been
  // away (calmer, zero-guilt surfaces); steady = everything in between.
  const mood =
    motivation.streakDays >= 3 ||
    (motivation.weekly.deltaKg !== null && motivation.weekly.deltaKg <= -0.3)
      ? "bloom"
      : dashboard.quietStatus === "quiet_3d" ||
          dashboard.quietStatus === "long_gap_14d"
        ? "quiet"
        : "steady";

  // Compare against the latest weight before today's patient row (or against
  // today's staff row when the patient is adding their first self row).
  const todayIndex = today
    ? measurements.findIndex((row) => row.id === today.id)
    : measurements.length;
  const compareStartIndex = hasPatientToday
    ? todayIndex
    : measurements.length;
  let compareWeightKg: number | null = null;
  for (let index = compareStartIndex - 1; index >= 0; index -= 1) {
    const weight = measurements[index]?.weightKg;
    if (weight !== null && weight !== undefined) {
      compareWeightKg = weight;
      break;
    }
  }

  const defaults = {
    weight: fallback?.weightKg !== null && fallback?.weightKg !== undefined
      ? String(fallback.weightKg)
      : "",
    waistCm: fallback?.waistCm !== null && fallback?.waistCm !== undefined
      ? String(fallback.waistCm)
      : "",
    systolic: fallback?.systolic !== null && fallback?.systolic !== undefined
      ? String(fallback.systolic)
      : "",
    diastolic: fallback?.diastolic !== null && fallback?.diastolic !== undefined
      ? String(fallback.diastolic)
      : "",
    note: "",
  };

  const chartPoints = measurements.map((row) => ({
    id: row.id,
    measuredAt: row.measuredAt.toISOString(),
    weightKg: row.weightKg,
    bmi: row.bmi,
  }));

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-brand-700 uppercase">
            {ctx.clinicName}
          </p>
          <h1 className="portal-hello mt-1 truncate text-2xl font-semibold tracking-tight text-slate-900">
            Hello, {ctx.patientName.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {ctx.patientCode} · updates are visible to your clinic care team.
          </p>
        </div>
        <form action={patientLogoutAction}>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-600"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </form>
      </div>

      <nav
        className="portal-tabs mt-5 grid grid-cols-4 gap-1 border p-1"
        aria-label="Portal sections"
      >
        {TABS.map((item) => {
          const active = item.key === tab;
          const Icon = item.icon;
          return (
            <Link
              key={item.key}
              href={`/portal?tab=${item.key}`}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center gap-1 rounded-full px-1.5 py-2 text-[11px] font-semibold transition ${
                active
                  ? "text-brand-800"
                  : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="text-center leading-tight">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="portal-mood mt-5 space-y-5" data-mood={mood}>
        {tab === "today" ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <section className="card p-4">
                <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                  Today
                </p>
                <p className="mt-1 text-xl font-semibold text-slate-900">
                  {today?.weightKg !== undefined && today?.weightKg !== null
                    ? `${today.weightKg} kg`
                    : "Not yet"}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  {today?.source === "PATIENT_SELF"
                    ? "Your update"
                    : today
                      ? "Clinic entry"
                      : "Add yours below"}
                </p>
              </section>
              <WeeklyDeltaCard
                deltaKg={motivation.weekly.deltaKg}
                thisWeekKg={motivation.weekly.thisWeekWeightKg}
                lastWeekKg={motivation.weekly.lastWeekWeightKg}
              />
              <StreakCard streakDays={motivation.streakDays} />
              <section className="card p-4">
                <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                  Last report
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {dashboard.lastMeasurement
                    ? formatDate(
                        dashboard.lastMeasurement.measuredAt,
                        ctx.clinicTimezone,
                      )
                    : "None"}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  {QUIET_STREAK_LABELS[dashboard.quietStatus]}
                </p>
              </section>
            </div>

            <JourneyCard goal={motivation.goal} hasGoal={goalWeightKg !== null} />

            <PatientDailyUpdateForm
              defaults={defaults}
              hasToday={hasPatientToday}
              compareWeightKg={compareWeightKg}
            />

            {activityOverview ? (
              <TodayActivityCard
                rows={activityOverview.today}
                summary={activityOverview.summary}
              />
            ) : null}

            {clinic?.doctorNote ? (
              <DoctorNoteCard note={clinic.doctorNote} timezone={ctx.clinicTimezone} />
            ) : null}

            <MilestoneBadges
              milestones={motivation.milestones}
              nextMilestone={motivation.nextMilestone}
            />

            <section className="card p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Recent updates
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    Your latest check-ins, newest first.
                  </p>
                </div>
                <Link
                  href="/portal?tab=progress"
                  className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-brand-700"
                >
                  All progress <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {dashboard.recent.length === 0 ? (
                <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                  No updates yet. Save today&apos;s weight above to start your
                  trend.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {dashboard.recent.slice(0, 5).map((row) => (
                    <li
                      key={row.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900">
                          {formatDate(row.measuredAt, ctx.clinicTimezone)}
                        </p>
                        <p className="text-xs text-slate-500">
                          {row.source === "PATIENT_SELF"
                            ? "Your update"
                            : "Recorded by clinic"}
                        </p>
                      </div>
                      <p className="font-semibold text-slate-900">
                        {formatNumber(row.weightKg, " kg")}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        ) : null}

        {tab === "progress" ? (
          <>
            <ProgressCharts points={chartPoints} />
            <section className="card overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Measurement history
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Only your own records are shown. Clinic and patient-portal
                  entries are labelled separately.
                </p>
              </div>
              {measurements.length === 0 ? (
                <div className="px-5 py-10 text-center text-xs text-slate-500">
                  Nothing recorded yet.
                </div>
              ) : (
                <MeasurementHistory
                  rows={[...measurements].reverse()}
                  timezone={ctx.clinicTimezone}
                />
              )}
            </section>
          </>
        ) : null}

        {tab === "clinic" && clinic ? (
          <>
            <section className="card p-5">
              <p className="text-xs font-semibold tracking-wide text-brand-700 uppercase">
                Your clinic
              </p>
              <h2 className="mt-1 text-xl font-semibold text-slate-900">
                {clinic.clinicName}
              </h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-500">Doctor</dt>
                  <dd className="text-right font-medium text-slate-900">
                    {clinic.doctorName ?? "Your care team"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-500">Next follow-up</dt>
                  <dd className="text-right font-medium text-slate-900">
                    {clinic.nextFollowUpAt
                      ? formatDateTime(
                          clinic.nextFollowUpAt,
                          clinic.timezone,
                        )
                      : "Not scheduled"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-500">Timezone</dt>
                  <dd className="text-right text-slate-700">
                    {clinic.timezone}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50/60 px-3.5 py-3 text-xs leading-5 text-slate-500">
                Contact the clinic directly to change an appointment or ask a
                clinical question. The portal is for your daily tracking only.
              </p>
            </section>
            {clinic.doctorNote ? (
              <DoctorNoteCard
                note={clinic.doctorNote}
                timezone={ctx.clinicTimezone}
                compact
              />
            ) : null}
          </>
        ) : null}

        {tab === "profile" && profile ? (
          <>
            <PatientGoalForm goalWeightKg={profile.goalWeightKg} />

            <section className="card p-5">
              <h2 className="text-sm font-semibold text-slate-900">
                My registration answers
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Read-only. These are the answers from your latest submitted
                intake form. Ask the clinic if something needs correcting.
              </p>

              {!profile.intake ? (
                <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                  No submitted intake form is linked to your record.
                </p>
              ) : (
                <div className="mt-4">
                  <p className="text-xs font-semibold text-slate-700">
                    {profile.intake.formName} · v{profile.intake.versionNo}
                    {profile.intake.submittedAt
                      ? ` · ${formatDateTime(
                          profile.intake.submittedAt,
                          ctx.clinicTimezone,
                        )}`
                      : ""}
                  </p>
                  <dl className="mt-3 divide-y divide-slate-100">
                    {profile.intake.answers.map((answer, index) => (
                      <div
                        key={`${answer.label}-${index}`}
                        className="grid gap-1 py-2.5 sm:grid-cols-[11rem_1fr] sm:gap-4"
                      >
                        <dt className="text-xs font-medium text-slate-500">
                          {answer.label}
                        </dt>
                        <dd className="text-sm break-words text-slate-900">
                          {formatAnswer(answer.value, answer.options)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </section>

            <section className="card p-5">
              <h2 className="text-sm font-semibold text-slate-900">My details</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Name</dt>
                  <dd className="text-right text-slate-900">
                    {profile.fullName}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Patient code</dt>
                  <dd className="font-mono text-slate-900">
                    {profile.patientCode}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Phone</dt>
                  <dd className="text-right text-slate-900">
                    {profile.phone ?? "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Email</dt>
                  <dd className="text-right break-all text-slate-900">
                    {profile.email ?? "—"}
                  </dd>
                </div>
              </dl>
            </section>

            <PatientPasswordForm />
          </>
        ) : null}
      </div>
    </>
  );
}

function PortalFallback() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-8 w-48 rounded bg-slate-200/70" />
      <div className="h-16 rounded-xl bg-slate-100" />
      <div className="h-56 rounded-2xl bg-slate-100" />
      <div className="grid grid-cols-3 gap-2">
        <div className="h-24 rounded-xl bg-slate-100" />
        <div className="h-24 rounded-xl bg-slate-100" />
        <div className="h-24 rounded-xl bg-slate-100" />
      </div>
    </div>
  );
}

export default function PatientPortalPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PortalFallback />}>
      <PortalContent searchParams={searchParams} />
    </Suspense>
  );
}
