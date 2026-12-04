import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Building2, Phone, ShieldCheck, UserRound } from "lucide-react";
import { DoctorNoteCard, SectionHeading } from "@/components/portal/dashboard-cards";
import { formatAnswer, formatDateTime } from "@/components/portal/format";
import { PatientGoalForm } from "@/components/portal/patient-goal-form";
import { PatientPasswordForm } from "@/components/portal/patient-password-form";
import { PortalNav } from "@/components/portal/portal-nav";
import { loadPatientPageContext } from "@/lib/auth/patient-guards";
import {
  getPortalClinicInfo,
  getPortalProfile,
  portalContextFromAuth,
} from "@/modules/portal/service";

export const metadata: Metadata = {
  title: "Profile",
  robots: { index: false, follow: false },
};

async function ProfileContent() {
  const auth = await loadPatientPageContext();
  const ctx = portalContextFromAuth(auth);
  const [profile, clinic] = await Promise.all([
    getPortalProfile(ctx),
    getPortalClinicInfo(ctx),
  ]);

  return (
    <div>
      <header>
        <h1 className="portal-hello text-2xl font-semibold tracking-tight text-slate-900">
          Profile
        </h1>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          Your details, your goal and your clinic — all in one place.
        </p>
      </header>

      <PortalNav active="profile" />

      <div className="mt-5 space-y-4">
        <section className="card p-5">
          <SectionHeading
            icon={UserRound}
            title="My details"
            description="Read-only. Ask the clinic to correct anything that is wrong."
          />
          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Name</dt>
              <dd className="text-right text-slate-900">{profile.fullName}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Patient code</dt>
              <dd className="font-mono text-slate-900">{profile.patientCode}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Phone</dt>
              <dd className="text-right text-slate-900">{profile.phone ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Email</dt>
              <dd className="text-right break-all text-slate-900">{profile.email ?? "—"}</dd>
            </div>
          </dl>
        </section>

        <PatientGoalForm goalWeightKg={profile.goalWeightKg} />

        {clinic ? (
          <section className="card p-5">
            <SectionHeading
              icon={Building2}
              title="My clinic"
              description="Who looks after your record and when to contact them."
            />
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-4">
                <dt className="text-slate-500">Clinic</dt>
                <dd className="text-right font-medium text-slate-900">{clinic.clinicName}</dd>
              </div>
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
                    ? formatDateTime(clinic.nextFollowUpAt, clinic.timezone)
                    : "Not scheduled"}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="text-slate-500">Timezone</dt>
                <dd className="text-right text-slate-700">{clinic.timezone}</dd>
              </div>
            </dl>
            {clinic.nextFollowUpSource === "consultation" ? (
              <p className="mt-3 rounded-lg border border-amber-200/70 bg-amber-50/60 px-3.5 py-3 text-[11px] leading-5 text-amber-900">
                This date is your doctor&apos;s follow-up recommendation, not a confirmed
                booking. Check My plan for appointments that are actually scheduled.
              </p>
            ) : null}
            <p className="mt-3 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3.5 py-3 text-xs leading-5 text-slate-500">
              <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Contact the clinic directly to change an appointment or ask a clinical
              question. The portal is for your own tracking.
            </p>
            <Link
              href="/portal/plan"
              className="mt-3 inline-flex min-h-11 items-center text-xs font-semibold text-brand-700"
            >
              See my appointments →
            </Link>
          </section>
        ) : null}

        {clinic?.doctorNote ? (
          <DoctorNoteCard note={clinic.doctorNote} timezone={ctx.clinicTimezone} compact />
        ) : null}

        <section className="card p-5">
          <SectionHeading
            icon={ShieldCheck}
            title="My registration answers"
            description="The answers from your latest submitted form. Read-only."
          />
          {!profile.intake ? (
            <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
              No submitted intake form is linked to your record.
            </p>
          ) : (
            <div className="mt-4">
              <p className="text-xs font-semibold text-slate-700">
                {profile.intake.formName} · v{profile.intake.versionNo}
                {profile.intake.submittedAt
                  ? ` · ${formatDateTime(profile.intake.submittedAt, ctx.clinicTimezone)}`
                  : ""}
              </p>
              <dl className="mt-3 divide-y divide-slate-100">
                {profile.intake.answers.map((answer, index) => (
                  <div
                    key={`${answer.label}-${index}`}
                    className="grid gap-1 py-2.5 sm:grid-cols-[11rem_1fr] sm:gap-4"
                  >
                    <dt className="text-xs font-medium text-slate-500">{answer.label}</dt>
                    <dd className="text-sm break-words text-slate-900">
                      {formatAnswer(answer.value, answer.options)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </section>

        <PatientPasswordForm />

        <p className="pb-2 text-center text-[11px] leading-5 text-slate-400">
          SlimCare keeps your record private to your clinic. We never share your data
          with other clinics.
        </p>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-32 rounded bg-slate-200/70" />
          <div className="h-40 rounded-2xl bg-slate-100" />
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
