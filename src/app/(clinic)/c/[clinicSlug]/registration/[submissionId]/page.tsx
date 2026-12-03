import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Permission } from "@/generated/prisma/enums";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/dashboard/page-header";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { SubmissionReviewActions } from "@/components/intake/submission-review-actions";
import { NotFoundError } from "@/lib/auth/errors";
import { hasPermission } from "@/lib/auth/guards";
import { loadTenantContext } from "@/lib/auth/page-context";
import { getSubmissionDetail, type SubmissionDetail } from "@/modules/intake/service";

export const metadata: Metadata = { title: "Submission detail" };

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  DRAFT: { label: "Draft", className: "bg-slate-100 text-slate-600" },
  SUBMITTED: { label: "New submission", className: "bg-brand-50 text-brand-700" },
  UNDER_REVIEW: { label: "Under review", className: "bg-amber-50 text-amber-700" },
  REVIEWED: { label: "Reviewed", className: "bg-emerald-50 text-emerald-700" },
  REQUIRES_INFO: { label: "Needs information", className: "bg-rose-50 text-rose-700" },
};

function formatDateTime(date: Date | null, timezone: string): string {
  if (!date) {
    return "—";
  }
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  }).format(date);
}

function SubmissionDetailView({
  detail,
  clinicSlug,
  timezone,
  canReview,
}: {
  detail: SubmissionDetail;
  clinicSlug: string;
  timezone: string;
  canReview: boolean;
}) {
  const status = STATUS_STYLES[detail.status] ?? STATUS_STYLES.DRAFT;
  const consentText =
    typeof detail.consentSnapshot?.text === "string"
      ? detail.consentSnapshot.text
      : null;
  const consentVersion =
    typeof detail.consentSnapshot?.noticeVersion === "string"
      ? detail.consentSnapshot.noticeVersion
      : null;

  return (
    <>
      <PageHeader
        eyebrow={detail.patient?.patientCode ?? "Intake submission"}
        title={detail.patient?.fullName ?? "Patient submission"}
        description={`${detail.form.name} · version ${detail.formVersion.versionNo} · submitted ${formatDateTime(
          detail.submittedAt ?? detail.createdAt,
          timezone,
        )}`}
        actions={
          <Link href={`/c/${clinicSlug}/registration`} className="btn-secondary">
            Back to queue
          </Link>
        }
      />

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase ${status.className}`}
        >
          {status.label}
        </span>
        {detail.duplicateReviewRequired ? (
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800 uppercase">
            Duplicate review required
          </span>
        ) : null}
        {detail.duplicateMatchLabel ? (
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
            {detail.duplicateMatchLabel}
          </span>
        ) : null}
      </div>

      <section className="card mt-6 p-6">
        <h2 className="text-sm font-semibold text-slate-900">Submission summary</h2>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs text-slate-500">Patient</dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {detail.patient?.fullName ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Patient code</dt>
            <dd className="mt-0.5 font-mono text-slate-900">
              {detail.patient?.patientCode ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Phone</dt>
            <dd className="mt-0.5 text-slate-900">{detail.patient?.phone ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Submitted</dt>
            <dd className="mt-0.5 text-slate-900">
              {formatDateTime(detail.submittedAt, timezone)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Form version</dt>
            <dd className="mt-0.5 text-slate-900">
              v{detail.formVersion.versionNo}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Last reviewed</dt>
            <dd className="mt-0.5 text-slate-900">
              {formatDateTime(detail.reviewedAt, timezone)}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-slate-500">Version checksum</dt>
            <dd className="mt-0.5 truncate font-mono text-xs text-slate-600">
              {detail.formVersion.checksum ?? "—"}
            </dd>
          </div>
        </dl>
      </section>

      {detail.duplicateReviewRequired && detail.duplicateCandidate ? (
        <section className="card mt-6 border-amber-200 p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Existing patient match
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            This submission is currently linked to the existing patient below.
            Staff must confirm the link or create a new record; no merge has been
            performed.
          </p>
          <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50/50 p-4 text-sm">
            <p className="font-semibold text-slate-900">
              {detail.duplicateCandidate.fullName}
            </p>
            <p className="mt-1 font-mono text-xs text-slate-600">
              {detail.duplicateCandidate.patientCode}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {detail.duplicateCandidate.phone ?? "No phone recorded"}
            </p>
          </div>
        </section>
      ) : null}

      <div className="mt-6 space-y-5">
        {detail.sections.map((section) => (
          <section key={section.key} className="card overflow-hidden">
            <div className="border-b border-slate-100 bg-slate-50/60 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                {section.title}
              </h2>
              {section.description ? (
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  {section.description}
                </p>
              ) : null}
            </div>
            <dl className="divide-y divide-slate-100">
              {section.answers.map((answer) => (
                <div
                  key={answer.fieldId}
                  className="grid gap-1 px-5 py-3.5 sm:grid-cols-[14rem_1fr] sm:gap-6"
                >
                  <dt className="text-xs font-medium text-slate-500">
                    {answer.label}
                  </dt>
                  <dd className="text-sm leading-6 break-words whitespace-pre-wrap text-slate-900">
                    {answer.displayValue}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>

      {consentVersion ? (
        <section className="card mt-6 p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Consent snapshot
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Notice version {consentVersion}
            {typeof detail.consentSnapshot?.acceptedAt === "string"
              ? ` · accepted ${detail.consentSnapshot.acceptedAt}`
              : ""}
          </p>
          {consentText ? (
            <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-sm leading-6 text-slate-700">
              {consentText}
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="card mt-6 p-6">
        <h2 className="text-sm font-semibold text-slate-900">Recorded information</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          These answers are patient-reported and are shown exactly as recorded on
          the pinned form version. They are for clinic review and do not constitute
          a diagnosis, treatment recommendation or medical advice.
        </p>
      </section>

      <SubmissionReviewActions
        clinicSlug={clinicSlug}
        submissionId={detail.id}
        duplicateReviewRequired={detail.duplicateReviewRequired}
        duplicateMatchType={detail.duplicateMatchType}
        canReview={canReview}
      />
    </>
  );
}

async function Content({
  params,
}: {
  params: Promise<{ clinicSlug: string; submissionId: string }>;
}) {
  const { clinicSlug, submissionId } = await params;
  const result = await loadTenantContext(clinicSlug);
  if (!result.ok) {
    return <TenantAccessError error={result.error} />;
  }

  const { ctx } = result;
  let detail: SubmissionDetail;
  try {
    detail = await getSubmissionDetail(ctx, submissionId);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  return (
    <SubmissionDetailView
      detail={detail}
      clinicSlug={ctx.clinicSlug}
      timezone={ctx.clinicTimezone}
      canReview={hasPermission(ctx, Permission.INTAKE_SUBMISSION_REVIEW)}
    />
  );
}

export default function SubmissionDetailPage({
  params,
}: {
  params: Promise<{ clinicSlug: string; submissionId: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}
