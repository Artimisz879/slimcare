import Link from "next/link";
import type {
  ConsultationDetail,
  ConsultationRevisionView,
} from "@/modules/consultations/service";
import { ConsultationForm } from "./consultation-form";

const OBSERVATION_LABELS: Record<string, string> = {
  SYMPTOM: "Symptom",
  SIDE_EFFECT: "Side effect",
  VITAL_SIGN: "Vital sign",
  EXAM_FINDING: "Examination finding",
  OTHER: "Other",
};

function formatDate(date: Date | null, timezone: string): string {
  if (!date) {
    return "—";
  }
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

function dateInputValue(date: Date | null): string {
  return date ? date.toISOString().slice(0, 10) : "";
}

function StatusBadge({ status }: { status: string }) {
  const className =
    status === "AMENDED"
      ? "bg-amber-50 text-amber-700"
      : status === "DRAFT"
        ? "bg-slate-100 text-slate-600"
        : "bg-emerald-50 text-emerald-700";
  const label =
    status === "AMENDED"
      ? "Amendment"
      : status === "DRAFT"
        ? "Draft"
        : "Finalised";
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${className}`}
    >
      {label}
    </span>
  );
}

function ClinicalContent({
  revision,
  timezone,
}: {
  revision: ConsultationRevisionView;
  timezone: string;
}) {
  return (
    <div className="grid gap-4">
      <div>
        <h4 className="text-xs font-semibold text-slate-500 uppercase">
          Clinical notes
        </h4>
        <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-900">
          {revision.clinicalNotes}
        </p>
      </div>

      <div>
        <h4 className="text-xs font-semibold text-slate-500 uppercase">
          Observations
        </h4>
        {revision.observations.length === 0 ? (
          <p className="mt-1 text-sm text-slate-500">No observations recorded.</p>
        ) : (
          <ul className="mt-1 space-y-1.5 text-sm text-slate-900">
            {revision.observations.map((observation) => (
              <li key={observation.id} className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 uppercase">
                  {OBSERVATION_LABELS[observation.observationType] ??
                    observation.observationType}
                </span>
                <span>{observation.description}</span>
                {observation.severity ? (
                  <span className="text-xs text-slate-500">
                    · {observation.severity.toLowerCase()}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <h4 className="text-xs font-semibold text-slate-500 uppercase">
            Assessment
          </h4>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-900">
            {revision.assessment ?? "—"}
          </p>
        </div>
        <div>
          <h4 className="text-xs font-semibold text-slate-500 uppercase">Plan</h4>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-900">
            {revision.plan ?? "—"}
          </p>
        </div>
      </div>

      <div className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50/50 px-4 py-3 sm:grid-cols-2">
        <div>
          <h4 className="text-xs font-semibold text-slate-500 uppercase">
            Follow-up recommendation
          </h4>
          <p className="mt-1 whitespace-pre-wrap text-sm text-slate-900">
            {revision.followUpRecommendation ?? "—"}
          </p>
        </div>
        <div>
          <h4 className="text-xs font-semibold text-slate-500 uppercase">
            Follow-up date
          </h4>
          <p className="mt-1 text-sm text-slate-900">
            {formatDate(revision.followUpAt, timezone)}
          </p>
        </div>
      </div>
    </div>
  );
}

export function ConsultationDetailView({
  detail,
  clinicSlug,
  timezone,
}: {
  detail: ConsultationDetail;
  clinicSlug: string;
  timezone: string;
}) {
  const primaryRevision =
    detail.revisions.find((revision) => revision.id === detail.id) ??
    detail.revisions[detail.revisions.length - 1];

  return (
    <div className="grid gap-5 xl:grid-cols-3">
      <div className="space-y-5 xl:col-span-2">
        <section className="card p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-mono text-xs text-slate-500">
                {detail.patient.patientCode}
              </p>
              <h2 className="mt-0.5 text-lg font-semibold text-slate-900">
                {detail.patient.fullName}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {formatDateTime(detail.consultationDate, timezone)} ·{" "}
                {detail.doctorName}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={detail.status} />
              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                v{detail.version}
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-3 text-xs">
            <Link
              href={`/c/${clinicSlug}/patients/${detail.patient.id}?tab=consultations`}
              className="font-semibold text-brand-700 hover:text-brand-800"
            >
              Patient consultation history
            </Link>
            <Link
              href={`/c/${clinicSlug}/consultations`}
              className="font-semibold text-slate-500 hover:text-slate-800"
            >
              Back to clinic consultations
            </Link>
          </div>

          {detail.amendedFromId ? (
            <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
              This is revision v{detail.version} of an earlier consultation.
              Reason: {detail.amendmentReason ?? "not recorded"}. The original
              record and all prior revisions remain unchanged below.
            </p>
          ) : null}
        </section>

        <section className="card p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Consultation record
          </h2>
          <div className="mt-4">
            {primaryRevision ? (
              <ClinicalContent revision={primaryRevision} timezone={timezone} />
            ) : null}
          </div>
        </section>

        <section className="card overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Revision history
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Every amendment is append-only. The original base record is never
              overwritten; who amended, when, and which sections changed are
              retained here.
            </p>
          </div>
          <ol className="divide-y divide-slate-100">
            {detail.revisions.map((revision) => (
              <li key={revision.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-700">
                      v{revision.version}
                    </span>
                    <StatusBadge status={revision.status} />
                    <span className="text-sm font-medium text-slate-900">
                      {revision.doctorName}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500">
                    {formatDateTime(revision.createdAt, timezone)}
                  </span>
                </div>
                {revision.version === 1 ? (
                  <p className="mt-1 text-xs text-slate-500">
                    Original finalised consultation.
                  </p>
                ) : (
                  <div className="mt-1 space-y-1 text-xs text-slate-600">
                    <p>
                      <span className="font-semibold text-slate-700">
                        Reason:
                      </span>{" "}
                      {revision.amendmentReason ?? "not recorded"}
                    </p>
                    <p>
                      <span className="font-semibold text-slate-700">
                        Changed:
                      </span>{" "}
                      {revision.changedSections.length > 0
                        ? revision.changedSections.join(", ")
                        : "No clinical section changed"}
                    </p>
                  </div>
                )}
                <details className="mt-3">
                  <summary className="cursor-pointer text-xs font-semibold text-brand-700">
                    View revision content
                  </summary>
                  <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50/40 p-4">
                    <ClinicalContent revision={revision} timezone={timezone} />
                  </div>
                </details>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <aside className="space-y-5">
        {detail.canAmend ? (
          <section className="card p-5">
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-brand-700">
                Create an amendment revision
              </summary>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                The form starts from the selected revision. Saving appends a new
                revision and leaves every earlier row unchanged.
              </p>
              <div className="mt-4">
                <ConsultationForm
                  clinicSlug={clinicSlug}
                  patientId={detail.patient.id}
                  mode="amend"
                  consultationId={detail.id}
                  defaults={{
                    clinicalNotes: primaryRevision?.clinicalNotes ?? "",
                    observations:
                      primaryRevision?.observations.map((observation) => ({
                        observationType: observation.observationType,
                        description: observation.description,
                        severity: observation.severity ?? "",
                      })) ?? [],
                    assessment: primaryRevision?.assessment ?? "",
                    plan: primaryRevision?.plan ?? "",
                    followUpRecommendation:
                      primaryRevision?.followUpRecommendation ?? "",
                    followUpAt: dateInputValue(primaryRevision?.followUpAt ?? null),
                  }}
                />
              </div>
            </details>
          </section>
        ) : (
          <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">Amendments</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Only the doctor who authored this consultation or the patient&apos;s
              active doctor of record can add a revision. Your role has read-only
              access to this record.
            </p>
          </section>
        )}

        <section className="card p-5">
          <h2 className="text-sm font-semibold text-slate-900">Ownership</h2>
          <dl className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500">Original doctor</dt>
              <dd className="text-right font-medium text-slate-900">
                {detail.revisions[0]?.doctorName ?? "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500">Current revision by</dt>
              <dd className="text-right font-medium text-slate-900">
                {primaryRevision?.doctorName ?? "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500">Finalised</dt>
              <dd className="text-right text-slate-900">
                {formatDateTime(detail.finalisedAt ?? detail.createdAt, timezone)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500">Revisions</dt>
              <dd className="text-right text-slate-900">{detail.revisions.length}</dd>
            </div>
          </dl>
        </section>
      </aside>
    </div>
  );
}
