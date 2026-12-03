import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { CreatePatientForm } from "@/components/patients/create-patient-form";
import { loadTenantContext } from "@/lib/auth/page-context";
import { canCreatePatient } from "@/modules/patients/service";

export const metadata: Metadata = { title: "Create patient" };

async function Content({ params }: { params: Promise<{ clinicSlug: string }> }) {
  const { clinicSlug } = await params;
  const result = await loadTenantContext(clinicSlug);
  if (!result.ok) {
    return <TenantAccessError error={result.error} />;
  }

  const { ctx } = result;
  if (!canCreatePatient(ctx)) {
    return (
      <>
        <PageHeader
          eyebrow={ctx.clinicName}
          title="Create patient"
          description="Manual patient creation is available to administrators and nurses for walk-in visitors."
          actions={
            <Link href={`/c/${ctx.clinicSlug}/patients`} className="btn-secondary">
              Back to directory
            </Link>
          }
        />
        <section className="card mt-6 p-6">
          <h2 className="text-sm font-semibold text-slate-900">Restricted</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Your role can read the patient directory but cannot create a patient
            record. Ask a clinic administrator if a walk-in needs to be registered.
          </p>
        </section>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow={ctx.clinicName}
        title="Create patient"
        description="Register a walk-in patient. The record is marked as staff-created and uses the intake form's validation rules."
        actions={
          <Link href={`/c/${ctx.clinicSlug}/patients`} className="btn-secondary">
            Back to directory
          </Link>
        }
      />
      <CreatePatientForm clinicSlug={ctx.clinicSlug} />
    </>
  );
}

export default function NewPatientPage({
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
