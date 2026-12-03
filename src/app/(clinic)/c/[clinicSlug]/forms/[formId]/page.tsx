import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Permission } from "@/generated/prisma/enums";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { FormBuilder } from "@/components/intake/form-builder";
import { NotFoundError } from "@/lib/auth/errors";
import { hasPermission } from "@/lib/auth/guards";
import { loadTenantContext } from "@/lib/auth/page-context";
import { getFormBuilderData } from "@/modules/intake/builder-service";

export const metadata: Metadata = { title: "Form builder" };

async function Content({
  params,
}: {
  params: Promise<{ clinicSlug: string; formId: string }>;
}) {
  const { clinicSlug, formId } = await params;
  const result = await loadTenantContext(clinicSlug);
  if (!result.ok) {
    return <TenantAccessError error={result.error} />;
  }

  const { ctx } = result;
  let data: Awaited<ReturnType<typeof getFormBuilderData>>;
  try {
    data = await getFormBuilderData(ctx, formId);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  return (
    <FormBuilder
      clinicSlug={ctx.clinicSlug}
      form={data.form}
      draftVersion={
        data.draftVersion ? { versionNo: data.draftVersion.versionNo } : null
      }
      publishedVersion={
        data.publishedVersion
          ? { versionNo: data.publishedVersion.versionNo }
          : null
      }
      nextVersionNo={data.nextVersionNo}
      editingSource={data.editingSource}
      initial={data.state}
      canManage={hasPermission(ctx, Permission.INTAKE_MANAGE)}
    />
  );
}

export default function FormBuilderPage({
  params,
}: {
  params: Promise<{ clinicSlug: string; formId: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}
