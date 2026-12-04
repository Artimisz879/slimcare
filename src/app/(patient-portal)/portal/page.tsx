import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, Bell, LogOut, TrendingUp } from "lucide-react";
import { TodayActivityCard } from "@/components/portal/activity-cards";
import {
  DoctorNoteCard,
  JourneyCard,
  MilestoneBadges,
  NextAppointmentCard,
  SectionHeading,
  StreakCard,
  WeightHero,
  WeeklyDeltaCard,
} from "@/components/portal/dashboard-cards";
import { formatDate, formatNumber, greetingFor } from "@/components/portal/format";
import { PatientDailyUpdateForm } from "@/components/portal/patient-daily-update-form";
import { PortalNav } from "@/components/portal/portal-nav";
import { getPortalActivityOverview } from "@/modules/activities/service";
import { getNextPortalAppointment } from "@/modules/appointments/service";
import { countUnreadNotifications } from "@/modules/notifications/service";
import { QUIET_STREAK_LABELS } from "@/modules/portal/daily";
import {
  getPortalClinicInfo,
  getPortalDashboard,
  getPortalMeasurements,
  portalContextFromAuth,
} from "@/modules/portal/service";
import { patientLogoutAction } from "@/modules/portal/actions";
import { loadPatientPageContext } from "@/lib/auth/patient-guards";

export const metadata: Metadata = {
  title: "My health portal",
  robots: { index: false, follow: false },
};

/**
 * Today — the patient's home screen.
 *
 * Every number is derived from recorded rows for this patient only. The page
 * opts out of prerendering through `loadPatientPageContext()` (session + clock).
 */

const LEGACY_TABS: Record<string, string> = {
  progress: "/portal/progress",
  clinic: "/portal/profile",
  profile: "/portal/profile",
};

function firstString(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

async function TodayContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const legacyTab = firstString(raw.tab);
  if (legacyTab && LEGACY_TABS[legacyTab]) {
    redirect(LEGACY_TABS[legacyTab]);
  }

  const auth = await loadPatientPageContext();
  const ctx = portalContextFromAuth(auth);
  const notice = firstString(raw.notice).slice(0, 160);

  const [measurements, clinic, activityOverview, nextAppointment, unread] =
    await Promise.all([
      getPortalMeasurements(ctx),
      getPortalClinicInfo(ctx),
      getPortalActivityOverview(ctx),
      getNextPortalAppointment(ctx),
      countUnreadNotifications(ctx),
    ]);

  const dashboard = await getPortalDashboard(ctx, new Date(), measurements);
  const motivation = dashboard.motivation;
  const goalWeightKg = ctx.goalWeightKg ?? null;

  const latest = dashboard.lastMeasurement;
  const previous =
    measurements.length >= 2 ? measurements[measurements.length - 2] : null;
  const startWeightKg = motivation.goal.startWeightKg;
  const hasPatientToday = dashboard.today?.source === "PATIENT_SELF";

  const fallback = dashboard.today ?? latest;
  const defaults = {
    weight: fallback?.weightKg != null ? String(fallback.weightKg) : "",
    waistCm: fallback?.waistCm != null ? String(fallback.waistCm) : "",
    systolic: fallback?.systolic != null ? String(fallback.systolic) : "",
    diastolic: fallback?.diastolic != null ? String(fallback.diastolic) : "",
    note: "",
  };

  const todayIndex = dashboard.today
    ? measurements.findIndex((row) => row.id === dashboard.today?.id)
    : measurements.length;
  const compareStartIndex = hasPatientToday ? todayIndex : measurements.length;
  let compareWeightKg: number | null = null;
  for (let index = compareStartIndex - 1; index >= 0; index -= 1) {
    const weight = measurements[index]?.weightKg;
    if (weight !== null && weight !== undefined) {
      compareWeightKg = weight;
      break;
    }
  }

  const mood =
    motivation.streakDays >= 3 ||
    (motivation.weekly.deltaKg !== null && motivation.weekly.deltaKg <= -0.3)
      ? "bloom"
      : dashboard.quietStatus === "quiet_3d" ||
          dashboard.quietStatus === "long_gap_14d"
        ? "quiet"
        : "steady";

  const firstName = ctx.patientName.split(" ")[0] ?? ctx.patientName;

  return (
    <div data-mood={mood}>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="portal-pill inline-flex rounded-full px-3 py-1 text-[10px] font-semibold uppercase">
            {ctx.clinicName}
          </p>
          <h1 className="portal-hello mt-3 text-[1.85rem] leading-[1.15] font-semibold tracking-tight text-balance text-slate-900 sm:text-[2.2rem]">
            {greetingFor(new Date(), ctx.clinicTimezone)}, {firstName}
          </h1>
          <p className="mt-1.5 text-sm leading-6 text-slate-600">
            {hasPatientToday
              ? "Your daily check-in is saved. Keep taking things one day at a time."
              : "A little progress, one day at a time."}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href="/portal/notifications"
            aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
            className="relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white/80 text-slate-600"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {unread > 0 ? (
              <span className="absolute -top-0.5 -right-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {unread > 9 ? "9+" : unread}
              </span>
            ) : null}
          </Link>
          <form action={patientLogoutAction}>
            <button
              type="submit"
              aria-label="Sign out"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white/80 text-slate-500"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </header>

      <PortalNav active="today" />

      {notice ? (
        <p
          role="status"
          className="mt-4 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-900"
        >
          {notice}
        </p>
      ) : null}

      <div className="mt-6 space-y-4 sm:space-y-5">
        <WeightHero
          latest={latest}
          previous={previous}
          goalWeightKg={goalWeightKg}
          startWeightKg={startWeightKg}
          quietLabel={QUIET_STREAK_LABELS[dashboard.quietStatus]}
          timezone={ctx.clinicTimezone}
        />

        <div className="grid grid-cols-2 gap-2">
          <WeeklyDeltaCard
            deltaKg={motivation.weekly.deltaKg}
            thisWeekKg={motivation.weekly.thisWeekWeightKg}
            lastWeekKg={motivation.weekly.lastWeekWeightKg}
          />
          <StreakCard streakDays={motivation.streakDays} />
        </div>

        <div id="daily-update" className="scroll-mt-6">
          <PatientDailyUpdateForm
            defaults={defaults}
            hasToday={hasPatientToday}
            compareWeightKg={compareWeightKg}
          />
        </div>

        <NextAppointmentCard appointment={nextAppointment} timezone={ctx.clinicTimezone} />

        <TodayActivityCard
          rows={activityOverview.today}
          summary={activityOverview.summary}
        />

        <JourneyCard goal={motivation.goal} hasGoal={goalWeightKg !== null} />

        {clinic?.doctorNote ? (
          <DoctorNoteCard note={clinic.doctorNote} timezone={ctx.clinicTimezone} />
        ) : null}

        <MilestoneBadges
          milestones={motivation.milestones}
          nextMilestone={motivation.nextMilestone}
        />

        <section className="card p-5">
          <SectionHeading
            icon={TrendingUp}
            title="Recent updates"
            description="Your latest check-ins, newest first."
            href="/portal/progress"
            linkLabel="All progress"
          />
          {dashboard.recent.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
              No updates yet. Save today&apos;s weight above to start your trend.
            </p>
          ) : (
            <>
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
              <Link
                href="/portal/progress"
                className="mt-3 inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-brand-700"
              >
                Open my progress
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function PortalFallback() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-8 w-48 rounded bg-slate-200/70" />
      <div className="h-40 rounded-2xl bg-slate-100" />
      <div className="grid grid-cols-2 gap-2">
        <div className="h-24 rounded-xl bg-slate-100" />
        <div className="h-24 rounded-xl bg-slate-100" />
      </div>
      <div className="h-56 rounded-2xl bg-slate-100" />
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
      <TodayContent searchParams={searchParams} />
    </Suspense>
  );
}
