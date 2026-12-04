import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { TodayActivityCard } from "@/components/portal/activity-cards";
import { NextAppointmentCard } from "@/components/portal/dashboard-cards";
import { JournalCalendar } from "@/components/portal/journal/calendar";
import { TrendCard } from "@/components/portal/journal/trend-chart";
import type { JournalPoint } from "@/components/portal/journal/trend";
import { getPortalActivityOverview } from "@/modules/activities/service";
import { getNextPortalAppointment } from "@/modules/appointments/service";
import { clinicDateOnly } from "@/modules/portal/daily";
import {
  getPortalClinicInfo,
  getPortalMeasurements,
  portalContextFromAuth,
} from "@/modules/portal/service";
import { loadPatientPageContext } from "@/lib/auth/patient-guards";

export const metadata: Metadata = {
  title: "Today",
  robots: { index: false, follow: false },
};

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

  const [measurements, clinic, activityOverview, nextAppointment] = await Promise.all([
    getPortalMeasurements(ctx),
    getPortalClinicInfo(ctx),
    getPortalActivityOverview(ctx),
    getNextPortalAppointment(ctx),
  ]);

  const today = clinicDateOnly(new Date(), ctx.clinicTimezone);
  const month = today.slice(0, 7);

  const points: JournalPoint[] = measurements.map((row) => ({
    day: clinicDateOnly(row.measuredAt, ctx.clinicTimezone),
    weight: row.weightKg,
    waist: row.waistCm,
  }));

  const loggedToday = points.some((point) => point.day === today);
  const firstName = ctx.patientName.split(" ")[0] ?? ctx.patientName;

  return (
    <>
      <h1 tabIndex={-1}>Welcome back, {firstName}.</h1>
      <p className="pj-intro">Here is your journal for today.</p>

      {notice ? <p className="pj-notice">{notice}</p> : null}

      <section className="pj-hero">
        <div className="pj-hero-copy">
          <h2>A moment for you</h2>
          <p>
            {loggedToday
              ? "Today is recorded. Add an update later if anything changes."
              : "How are things today? Record a check-in when you are ready."}
          </p>
          <a className="pj-primary" href="/portal/check-in">
            {loggedToday ? "Update today’s check-in" : "Log a check-in"}
          </a>
        </div>
        <div className="pj-bloom" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
          <b />
        </div>
      </section>

      <div className="pj-dashboard">
        <TrendCard
          points={points}
          today={today}
          rangeDays={30}
          title="Your progress"
          subtitle="Weight · last 30 days"
          linkHref="/portal/progress"
          linkLabel="View progress"
          idSuffix="today"
        />
        <JournalCalendar points={points} month={month} today={today} />
      </div>

      <div className="pj-dashboard" style={{ marginTop: 16 }}>
        <NextAppointmentCard
          appointment={nextAppointment}
          timezone={ctx.clinicTimezone}
        />
        <TodayActivityCard rows={activityOverview.today} summary={activityOverview.summary} />
      </div>

      {clinic?.doctorNote ? (
        <section className="pj-card" style={{ marginTop: 16 }}>
          <h2>A note from your clinic</h2>
          <p className="pj-muted" style={{ whiteSpace: "pre-wrap" }}>
            {clinic.doctorNote.text}
          </p>
          <p className="pj-muted">
            {clinic.doctorNote.doctorName}
          </p>
        </section>
      ) : null}
    </>
  );
}

function PortalFallback() {
  return (
    <div aria-busy="true" style={{ display: "grid", gap: 14 }}>
      <div style={{ height: 34, width: "60%", background: "#efe4e8", borderRadius: 10 }} />
      <div style={{ height: 190, background: "#f6ece9", borderRadius: 20 }} />
      <div style={{ height: 220, background: "#f7f0ec", borderRadius: 18 }} />
    </div>
  );
}

export default function PatientTodayPage({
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
