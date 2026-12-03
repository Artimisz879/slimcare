import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { ConsultationDetailView } from "@/components/consultations/consultation-detail";
import { ConsultationForm } from "@/components/consultations/consultation-form";
import { ConsultationList } from "@/components/consultations/consultation-list";
import { PatientContextPanel } from "@/components/consultations/patient-context-panel";
import { NotFoundError } from "@/lib/auth/errors";
import { loadTenantContext } from "@/lib/auth/page-context";
import { consultationIdSchema } from "@/modules/consultations/schemas";
import {
  canCreateConsultation,
  canReadConsultations,
  getConsultationDetail,
  getPatientConsultationContext,
  listConsultationPatientOptions,
  listConsultations,
  type ConsultationPatientContext,
} from "@/modules/consultations/service";

export const metadata: Metadata = { title: "Consultations" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function formatDateTime(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  }).format(date);
}

async function Content({
  params,
  searchParams,
}: {
  params: Promise<{ clinicSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { clinicSlug } = await params;
  const raw = await searchParams;
  const viewId = first(raw.view);
  const patientId = first(raw.patientId);
  const query = first(raw.q) ?? "";

  const result = await loadTenantContext(clinicSlug);
  if (!result.ok) {
    return <TenantAccessError error={result.error} />;
  }
  const { ctx } = result;

  if (!canReadConsultations(ctx)) {
    return (
      <>
        <PageHeader
          eyebrow={ctx.clinicName}
          title="Consultations"
          description="The doctor workspace keeps clinical documentation permission-controlled. Your role does not have consultation read access."
        />
      </>
    );
  }

  if (viewId) {
    if (!consultationIdSchema.safeParse(viewId).success) {
      notFound();
    }
    let detail;
    try {
      detail = await getConsultationDetail(ctx, viewId);
    } catch (error) {
      if (error instanceof NotFoundError) {
        notFound();
      }
      throw error;
    }
    const context = detail.canAmend
      ? await getPatientConsultationContext(ctx, detail.patient.id)
      : null;

    return (
      <>
        <PageHeader
          eyebrow={`${detail.patient.patientCode} · ${detail.patient.fullName}`}
          title="Consultation record"
          description={`${formatDateTime(
            detail.consultationDate,
            ctx.clinicTimezone,
          )} · ${detail.doctorName} · version ${detail.version} of ${
            detail.revisions.length
          } revision${detail.revisions.length === 1 ? "" : "s"}`}
          actions={
            <Link href={`/c/${ctx.clinicSlug}/consultations`} className="btn-secondary">
              Back to list
            </Link>
          }
        />
        <div className="mt-6">
          <ConsultationDetailView
            detail={detail}
            clinicSlug={ctx.clinicSlug}
            timezone={ctx.clinicTimezone}
          />
        </div>
        {context ? (
          <section className="card mt-5 p-6">
            <h2 className="text-sm font-semibold text-slate-900">
              Patient context for the amendment
            </h2>
            <div className="mt-4">
              <PatientContextPanel context={context} timezone={ctx.clinicTimezone} />
            </div>
          </section>
        ) : null}
      </>
    );
  }

  const canCreate = canCreateConsultation(ctx);
  let context: ConsultationPatientContext | null = null;
  if (canCreate && patientId) {
    if (!consultationIdSchema.safeParse(patientId).success) {
      notFound();
    }
    try {
      context = await getPatientConsultationContext(ctx, patientId);
    } catch (error) {
      if (error instanceof NotFoundError) {
        notFound();
      }
      throw error;
    }
  }

  const [list, options] = await Promise.all([
    listConsultations(ctx, { q: query }),
    canCreate ? listConsultationPatientOptions(ctx) : Promise.resolve([]),
  ]);

  return (
    <>
      <PageHeader
        eyebrow={ctx.clinicName}
        title="Consultations"
        description="Clinic-wide consultation documentation. Every record is tied to the patient, clinic and authoring doctor; corrections are appended as revisions."
        actions={
          <Link href={`/c/${ctx.clinicSlug}/patients`} className="btn-secondary">
            Patient directory
          </Link>
        }
      />

      <div className="mt-6 grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <section className="card p-4">
            <form method="get" className="flex flex-wrap items-end gap-3">
              <div className="min-w-0 flex-1">
                <label htmlFor="consultation-search" className="field-label">
                  Search by patient code or name
                </label>
                <input
                  id="consultation-search"
                  type="search"
                  name="q"
                  defaultValue={query}
                  maxLength={120}
                  className="field-input"
                  placeholder="SC-000001 or patient name"
                />
              </div>
              {patientId && context ? (
                <input type="hidden" name="patientId" value={patientId} />
              ) : null}
              <button type="submit" className="btn-secondary !w-auto">
                Search
              </button>
              {query ? (
                <Link
                  href={`/c/${ctx.clinicSlug}/consultations`}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  Clear
                </Link>
              ) : null}
            </form>
          </section>

          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Clinic consultation list
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Showing {list.rows.length} of {list.total} record
                  {list.total === 1 ? "" : "s"}.
                </p>
              </div>
              <span className="text-[10px] font-semibold text-slate-400 uppercase">
                Newest first
              </span>
            </div>
            <ConsultationList
              rows={list.rows}
              clinicSlug={ctx.clinicSlug}
              timezone={ctx.clinicTimezone}
            />
          </section>
        </div>

        <aside className="space-y-5">
          {canCreate ? (
            <section className="card p-5">
              <h2 className="text-sm font-semibold text-slate-900">
                New consultation
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Select a patient to load their personal information, allergies,
                current medications, latest questionnaire answers and historical
                measurements.
              </p>
              <form method="get" className="mt-4 grid gap-3">
                <div>
                  <label htmlFor="consultation-patient" className="field-label">
                    Patient
                  </label>
                  <select
                    id="consultation-patient"
                    name="patientId"
                    defaultValue={patientId ?? ""}
                    className="field-input"
                    required
                  >
                    <option value="" disabled>
                      Select a patient
                    </option>
                    {options.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.patientCode} · {option.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="btn-secondary !w-auto">
                  Load patient context
                </button>
              </form>
              {options.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  No active patients are available. Create a patient first.
                </p>
              ) : null}
            </section>
          ) : (
            <section className="card p-5">
              <h2 className="text-sm font-semibold text-slate-900">
                Recording consultations
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Only a doctor can record or amend consultations. Nurses and
                administrators keep read-only access where the role permits.
              </p>
            </section>
          )}

          <section className="card p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Amendment policy
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Saved consultations are finalised base records. Only the authoring
              doctor or the patient&apos;s active doctor of record can add a
              revision. Every revision keeps who amended, when, the reason and the
              changed sections.
            </p>
          </section>
        </aside>
      </div>

      {context ? (
        <section className="card mt-5 p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                New consultation for {context.patient.fullName}
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Patient context is read-only. Complete the documentation below to
                finalise the base record.
              </p>
            </div>
            <Link
              href={`/c/${ctx.clinicSlug}/patients/${context.patient.id}?tab=consultations`}
              className="text-xs font-semibold text-brand-700 hover:text-brand-800"
            >
              Patient consultation history
            </Link>
          </div>
          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            <div>
              <PatientContextPanel context={context} timezone={ctx.clinicTimezone} />
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Consultation documentation
              </h3>
              <div className="mt-4">
                <ConsultationForm
                  clinicSlug={ctx.clinicSlug}
                  patientId={context.patient.id}
                />
              </div>
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}

export default function ConsultationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ clinicSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}
