import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Permission } from "@/generated/prisma/enums";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/dashboard/page-header";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { RegistrationLinkPanel } from "@/components/clinics/registration-link-panel";
import { RevokeTokenButton } from "@/components/clinics/revoke-token-button";
import { hasPermission } from "@/lib/auth/guards";
import { loadTenantContext } from "@/lib/auth/page-context";
import { listRegistrationTokens } from "@/modules/clinics/service";
import {
  getRegistrationFormSummary,
  listSubmissions,
} from "@/modules/intake/service";

export const metadata: Metadata = { title: "Patient registration" };

function formatDate(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  }).format(date);
}

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  DRAFT: { label: "Draft", className: "bg-slate-100 text-slate-600" },
  SUBMITTED: { label: "New submission", className: "bg-brand-50 text-brand-700" },
  UNDER_REVIEW: { label: "Under review", className: "bg-amber-50 text-amber-700" },
  REVIEWED: { label: "Reviewed", className: "bg-emerald-50 text-emerald-700" },
  REQUIRES_INFO: { label: "Needs information", className: "bg-rose-50 text-rose-700" },
};

async function Content({ params }: { params: Promise<{ clinicSlug: string }> }) {
  const { clinicSlug } = await params;
  const result = await loadTenantContext(clinicSlug);
  if (!result.ok) {
    return <TenantAccessError error={result.error} />;
  }

  const { ctx } = result;
  const canReadSubmissions = hasPermission(ctx, Permission.INTAKE_SUBMISSION_READ);
  const [{ tokens, canManage }, submissions, registrationForm] = await Promise.all([
    listRegistrationTokens(ctx),
    canReadSubmissions ? listSubmissions(ctx) : Promise.resolve([]),
    getRegistrationFormSummary(ctx),
  ]);
  const duplicateCount = submissions.filter(
    (submission) => submission.duplicateReviewRequired,
  ).length;

  return (
    <>
      <PageHeader
        eyebrow={ctx.clinicName}
        title="Patient registration"
        description="Share the QR code or link with patients. Submitted intake forms arrive here and stay pinned to the exact form version that was used."
      />

      <section className="card mt-6 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Registration form
            </h2>
            {registrationForm.kind === "published" ? (
              <p className="mt-1 text-xs leading-5 text-slate-500">
                This clinic&apos;s registration links render{" "}
                <span className="font-medium text-slate-700">
                  {registrationForm.name}
                </span>{" "}
                at published version {registrationForm.versionNo}. Publishing a
                new version switches new patients automatically; existing
                submissions stay pinned to the version they used.
              </p>
            ) : registrationForm.kind === "disabled" ? (
              <p className="mt-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">
                Registration is currently closed.{" "}
                {registrationForm.name
                  ? `The selected form "${registrationForm.name}" is disabled.`
                  : "The selected form is disabled."}{" "}
                Enable it by publishing a new version, or choose another
                published form for registration.
              </p>
            ) : (
              <p className="mt-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
                No published intake form is available. Registration links will
                show an unavailable state until a form is published.
              </p>
            )}
          </div>
          <Link
            href={`/c/${ctx.clinicSlug}/forms`}
            className="btn-secondary !px-3 !py-2 text-xs"
          >
            Manage intake forms
          </Link>
        </div>
      </section>

      {canReadSubmissions ? (
        <section className="card mt-6 p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Intake submissions
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {submissions.length} submitted form
                {submissions.length === 1 ? "" : "s"}
                {duplicateCount > 0
                  ? ` · ${duplicateCount} flagged for duplicate review`
                  : ""}
                .
              </p>
            </div>
          </div>

          {submissions.length === 0 ? (
            <div className="mt-5 rounded-lg border border-dashed border-slate-200 px-4 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                No submissions yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Share the registration link or QR code. New forms appear here
                immediately after a patient submits.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {submissions.map((submission) => {
                const status = STATUS_STYLES[submission.status] ?? STATUS_STYLES.DRAFT;
                return (
                  <li key={submission.id}>
                    <Link
                      href={`/c/${ctx.clinicSlug}/registration/${submission.id}`}
                      className="flex flex-wrap items-center justify-between gap-3 py-4 transition hover:bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900">
                            {submission.patient?.fullName ?? "Patient record pending"}
                          </p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${status.className}`}
                          >
                            {status.label}
                          </span>
                          {submission.duplicateReviewRequired ? (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 uppercase">
                              Duplicate review
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {submission.patient
                            ? `${submission.patient.patientCode} · ${submission.patient.phone ?? "No phone"}`
                            : "No matching patient"}
                          {" · "}
                          {submission.formName} v{submission.versionNo}
                        </p>
                        {submission.duplicateMatchLabel ? (
                          <p className="mt-1 text-xs text-amber-700">
                            {submission.duplicateMatchLabel}
                          </p>
                        ) : null}
                      </div>
                      <div className="text-right text-xs text-slate-500">
                        <p>
                          {submission.submittedAt
                            ? formatDate(submission.submittedAt, ctx.clinicTimezone)
                            : formatDate(submission.createdAt, ctx.clinicTimezone)}
                        </p>
                        <p className="mt-1 font-medium text-brand-700">
                          Open submission
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : (
        <section className="card mt-6 p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Submission review is restricted
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Your role can assist with registration but cannot read submitted
            intake answers. Ask the clinic owner or administrator if you need
            access.
          </p>
        </section>
      )}

      <section className="card mt-6 p-6">
        <h2 className="text-sm font-semibold text-slate-900">
          How the QR code works
        </h2>
        <div className="mt-3 grid gap-4 text-sm leading-6 text-slate-600 sm:grid-cols-3">
          <p>
            <span className="font-semibold text-slate-900">1. Generate</span> a
            link for this clinic. A PNG QR code is rendered on the server from the
            same URL.
          </p>
          <p>
            <span className="font-semibold text-slate-900">2. Share</span> the QR
            at reception or print it. The URL opens the mobile registration route.
          </p>
          <p>
            <span className="font-semibold text-slate-900">3. Validate</span> the
            token is checked against its stored hash, purpose, expiry and
            revocation state on every visit.
          </p>
        </div>
      </section>

      {canManage ? (
        <RegistrationLinkPanel clinicSlug={ctx.clinicSlug} />
      ) : (
        <section className="card mt-6 p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            View-only access
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Your role can view registration links but cannot generate or revoke
            them. Ask the clinic owner or administrator if a new link is needed.
          </p>
        </section>
      )}

      <section className="card mt-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Registration links
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {tokens.filter((token) => token.active).length} active of{" "}
              {tokens.length} generated.
            </p>
          </div>
        </div>

        {tokens.length === 0 ? (
          <div className="mt-5 rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center">
            <p className="text-sm font-medium text-slate-700">
              No registration links yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Generate the clinic&apos;s first link and QR code above.
            </p>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {tokens.map((token) => (
              <li
                key={token.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-slate-900">
                      {token.label ?? "Registration link"}
                    </p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        token.active
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {token.state === "active"
                        ? "Active"
                        : token.state === "revoked"
                          ? "Revoked"
                          : token.state === "expired"
                            ? "Expired"
                            : "Exhausted"}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-slate-500">
                    token {token.tokenPrefix}••••••••
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Expires {formatDate(token.expiresAt, ctx.clinicTimezone)} ·{" "}
                    {token.usedCount.toLocaleString("en-MY")} /{" "}
                    {token.maxUses.toLocaleString("en-MY")} uses
                  </p>
                </div>
                {canManage && token.active ? (
                  <RevokeTokenButton
                    clinicSlug={ctx.clinicSlug}
                    tokenId={token.id}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default function RegistrationPage({
  params,
}: {
  params: Promise<{ clinicSlug: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}
