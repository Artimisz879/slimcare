import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { PublicRegistrationForm } from "@/components/intake/public-registration-form";
import { NotFoundError } from "@/lib/auth/errors";
import { loadTenantContext } from "@/lib/auth/page-context";
import { getFormPreviewData } from "@/modules/intake/builder-service";

export const metadata: Metadata = {
  title: "Form preview",
  robots: { index: false, follow: false },
};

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
  let preview: Awaited<ReturnType<typeof getFormPreviewData>>;
  try {
    preview = await getFormPreviewData(ctx, formId);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Preview
          </p>
          <p className="mt-0.5 text-sm font-semibold text-slate-900">
            {preview.formName} · v{preview.versionNo} ·{" "}
            {preview.fromDraft ? "saved draft" : "published version"}
          </p>
          {!preview.fromDraft ? (
            <p className="mt-1 text-xs text-slate-500">
              No saved draft exists, so this preview shows the current published
              version. Save a draft to preview unpublished changes.
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/c/${ctx.clinicSlug}/forms/${formId}`}
            className="btn-secondary !px-3 !py-2 text-xs"
          >
            Back to builder
          </Link>
          <Link
            href={`/c/${ctx.clinicSlug}/forms`}
            className="btn-secondary !px-3 !py-2 text-xs"
          >
            All forms
          </Link>
        </div>
      </div>

      <PublicRegistrationForm
        preview
        token=""
        clinicName={ctx.clinicName}
        clinicTimezone={ctx.clinicTimezone}
        formVersionId={preview.formVersionId}
        formTitle={preview.title}
        formDescription={preview.description}
        sections={preview.sections}
        consent={preview.consent}
        fields={preview.fields}
      />
    </>
  );
}

export default function PreviewPage({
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
