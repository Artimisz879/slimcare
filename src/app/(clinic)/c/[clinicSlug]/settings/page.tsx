import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/dashboard/page-header";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { ClinicSettingsForm } from "@/components/clinics/clinic-settings-form";
import { loadTenantContext } from "@/lib/auth/page-context";
import { getClinicProfile } from "@/modules/clinics/service";
import { Permission } from "@/generated/prisma/enums";

export const metadata: Metadata = { title: "Clinic settings" };

async function Content({ params }: { params: Promise<{ clinicSlug: string }> }) {
  const { clinicSlug } = await params;
  const result = await loadTenantContext(clinicSlug);
  if (!result.ok) {
    return <TenantAccessError error={result.error} />;
  }

  const { ctx } = result;
  const profile = await getClinicProfile(ctx, ctx.clinicId);
  const canEdit = ctx.permissions.includes(Permission.CLINIC_PROFILE_MANAGE);

  return (
    <>
      <PageHeader
        eyebrow={ctx.clinicName}
        title="Clinic settings"
        description="Manage the clinic profile, contact details, address, timezone and brand colour. Every change is validated and written to the audit trail."
      />
      <ClinicSettingsForm
        clinicSlug={ctx.clinicSlug}
        profile={profile}
        canEdit={canEdit}
      />
    </>
  );
}

export default function SettingsPage({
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
