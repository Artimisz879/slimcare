import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  Building2,
  ChevronRight,
  LogOut,
  TrendingUp,
  User as UserIcon,
  Weight,
} from "lucide-react";
import { PatientDailyUpdateForm } from "@/components/portal/patient-daily-update-form";
import { PatientPasswordForm } from "@/components/portal/patient-password-form";
import { ProgressCharts } from "@/components/progress/progress-charts";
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

function ChangeValue({ value }: { value: number | null }) {
  if (value === null) {
    return <span className="text-slate-400">—</span>;
  }
  const down = value < 0;
  return (
    <span
      className={
        down ? "font-semibold text-emerald-700" : "font-semibold text-slate-900"
      }
    >
      {value > 0 ? "+" : ""}
      {value.toFixed(2)} kg
    </span>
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

  const [dashboard, measurements, clinic, profile] = await Promise.all([
    getPortalDashboard(ctx),
    getPortalMeasurements(ctx),
    getPortalClinicInfo(ctx),
    getPortalProfile(ctx),
  ]);

  const today = dashboard.today;
  const fallback = today ?? dashboard.lastMeasurement;
  const hasPatientToday = today?.source === "PATIENT_SELF";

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
          <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight text-slate-900">
            Hello, {ctx.patientName.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {ctx.patientCode} · updates are visible to your clinic care team.
          </p>
        </div>
        <form action={patientLogoutAction}>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </form>
      </div>

      <nav
        className="mt-5 grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-white p-1"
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
              className={`flex flex-col items-center gap-1 rounded-lg px-1.5 py-2 text-[11px] font-semibold transition ${
                active
                  ? "bg-brand-50 text-brand-800"
                  : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="text-center leading-tight">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-5 space-y-5">
        {tab === "today" ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              <section className="card p-3">
                <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                  Today
                </p>
                <p className="mt-1 text-lg font-semibold text-slate-900">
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
              <section className="card p-3">
                <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                  Weekly change
                </p>
                <p className="mt-1 text-lg">
                  <ChangeValue value={dashboard.weeklyChangeKg} />
                </p>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  First to latest
                </p>
              </section>
              <section className="card p-3">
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

            <PatientDailyUpdateForm defaults={defaults} hasToday={hasPatientToday} />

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
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700"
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

        {tab === "clinic" ? (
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
          </>
        ) : null}

        {tab === "profile" ? (
          <>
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
