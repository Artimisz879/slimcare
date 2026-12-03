import Link from "next/link";
import type { TenantContext } from "@/lib/auth/guards";
import {
  canCreateConsultation,
  canReadConsultations,
  getPatientConsultationContext,
  listPatientConsultations,
} from "@/modules/consultations/service";
import { ConsultationForm } from "./consultation-form";
import { ConsultationList } from "./consultation-list";
import { PatientContextPanel } from "./patient-context-panel";

export async function ConsultationsTab({
  ctx,
  patientId,
}: {
  ctx: TenantContext;
  patientId: string;
}) {
  if (!canReadConsultations(ctx)) {
    return (
      <section className="card p-6">
        <h2 className="text-sm font-semibold text-slate-900">Consultations</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          Your role does not have consultation read access. Ask a clinic
          administrator if you need this for your duties.
        </p>
      </section>
    );
  }

  const [rows, context] = await Promise.all([
    listPatientConsultations(ctx, patientId),
    canCreateConsultation(ctx)
      ? getPatientConsultationContext(ctx, patientId)
      : Promise.resolve(null),
  ]);
  const canCreate = canCreateConsultation(ctx);

  return (
    <div className="space-y-5">
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Consultation history
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Finalised documentation only. Amendments are appended as new
              revisions and the original record stays unchanged.
            </p>
          </div>
          <Link
            href={`/c/${ctx.clinicSlug}/consultations`}
            className="text-xs font-semibold text-brand-700 hover:text-brand-800"
          >
            Clinic-wide list
          </Link>
        </div>
        <div className="px-1 py-1">
          <ConsultationList
            rows={rows}
            clinicSlug={ctx.clinicSlug}
            timezone={ctx.clinicTimezone}
            showPatient={false}
          />
        </div>
      </section>

      {canCreate && context ? (
        <section className="card p-6">
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-brand-700">
              Record a new consultation
            </summary>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              Review the patient context, then document the encounter. The record
              is finalised on save and becomes an immutable base record.
            </p>
            <div className="mt-5 grid gap-5 xl:grid-cols-2">
              <div>
                <PatientContextPanel
                  context={context}
                  timezone={ctx.clinicTimezone}
                />
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  New consultation
                </h3>
                <div className="mt-4">
                  <ConsultationForm
                    clinicSlug={ctx.clinicSlug}
                    patientId={context.patient.id}
                  />
                </div>
              </div>
            </div>
          </details>
        </section>
      ) : (
        <section className="card p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Recording consultations
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Only a doctor can record or amend consultations. Nurses and
            administrators keep read-only access where the role permits.
          </p>
        </section>
      )}
    </div>
  );
}
