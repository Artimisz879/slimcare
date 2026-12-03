import type { ReactNode } from "react";
import { ComingSoon } from "@/components/dashboard/coming-soon";
import { PageHeader } from "@/components/dashboard/page-header";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { loadTenantContext } from "@/lib/auth/page-context";

export async function PhasePage({
  clinicSlug,
  title,
  phase,
  description,
  actions,
}: {
  clinicSlug: string;
  title: string;
  phase: string;
  description: string;
  actions?: ReactNode;
}) {
  const result = await loadTenantContext(clinicSlug);
  if (!result.ok) {
    return <TenantAccessError error={result.error} />;
  }

  return (
    <>
      <PageHeader
        eyebrow={result.ctx.clinicName}
        title={title}
        description="This module is part of the planned clinic workspace. The navigation route is live so the workspace structure is stable from Phase 2 onward."
        actions={actions}
      />
      <ComingSoon phase={phase} title={title} description={description} />
    </>
  );
}
