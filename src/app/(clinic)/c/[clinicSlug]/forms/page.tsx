import type { Metadata } from "next";
import { Suspense } from "react";
import { Permission } from "@/generated/prisma/enums";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { CreateFormPanel } from "@/components/intake/create-form-panel";
import { FormRowActions } from "@/components/intake/form-row-actions";
import { hasPermission } from "@/lib/auth/guards";
import { loadTenantContext } from "@/lib/auth/page-context";
import { listIntakeForms } from "@/modules/intake/service";

export const metadata: Metadata = { title: "Intake forms" };

function formatDate(date: Date | null, timezone: string): string {
  if (!date) {
    return "—";
  }
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  }).format(date);
}

const STATUS_META: Record<string, { label: string; className: string }> = {
  PUBLISHED: { label: "Published", className: "bg-emerald-50 text-emerald-700" },
  DRAFT: { label: "Draft", className: "bg-amber-50 text-amber-700" },
  RETIRED: { label: "Disabled", className: "bg-slate-100 text-slate-600" },
};

async function Content({ params }: { params: Promise<{ clinicSlug: string }> }) {
  const { clinicSlug } = await params;
  const result = await loadTenantContext(clinicSlug);
  if (!result.ok) {
    return <TenantAccessError error={result.error} />;
  }

  const { ctx } = result;
  const canManage = hasPermission(ctx, Permission.INTAKE_MANAGE);
  const forms = await listIntakeForms(ctx);

  return (
    <>
      <PageHeader
        eyebrow={ctx.clinicName}
        title="Intake forms"
        description="Build the questionnaire patients complete at registration. Saving edits a draft; publishing freezes a new immutable version. Every submission keeps the labels, options and consent text from the version used at the time."
      />

      {canManage ? <CreateFormPanel clinicSlug={ctx.clinicSlug} /> : null}

      {forms.length === 0 ? (
        <section className="card mt-6 p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            No intake form configured
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            This clinic has no intake form. A default form is normally seeded
            when the clinic workspace is created. Ask the clinic owner to create
            one.
          </p>
        </section>
      ) : (
        <div className="mt-6 space-y-5">
          {forms.map((form) => {
            const status = STATUS_META[form.status] ?? STATUS_META.DRAFT;
            return (
              <section key={form.id} className="card p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-slate-900">
                        {form.name}
                      </h2>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${status.className}`}
                      >
                        {status.label}
                      </span>
                      {form.isDefault ? (
                        <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-700 uppercase">
                          Registration form
                        </span>
                      ) : null}
                      {form.draftVersion ? (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 uppercase">
                          Draft v{form.draftVersion.versionNo}
                        </span>
                      ) : null}
                    </div>

                    <dl className="mt-3 grid gap-x-8 gap-y-1 text-xs text-slate-500 sm:grid-cols-2">
                      <div className="flex gap-2">
                        <dt className="font-medium text-slate-600">Published</dt>
                        <dd>
                          {form.publishedVersion
                            ? `Version ${form.publishedVersion.versionNo} · ${form.publishedVersion.fieldCount} fields · ${form.publishedVersion.sectionCount} sections`
                            : "Not published yet"}
                        </dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="font-medium text-slate-600">Submissions</dt>
                        <dd>{form.submissionCount.toLocaleString("en-MY")}</dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="font-medium text-slate-600">Updated</dt>
                        <dd>{formatDate(form.updatedAt, ctx.clinicTimezone)}</dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="font-medium text-slate-600">Consent</dt>
                        <dd>
                          {form.publishedVersion?.consentVersion ??
                            (form.draftVersion ? "Draft only" : "—")}
                        </dd>
                      </div>
                    </dl>

                    {form.draftVersion ? (
                      <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs leading-5 text-amber-900">
                        Draft v{form.draftVersion.versionNo} is not live. Open the
                        builder to save or publish it; the public form keeps using
                        published version{" "}
                        {form.publishedVersion?.versionNo ?? "—"} until then.
                      </p>
                    ) : null}

                    {form.status === "RETIRED" ? (
                      <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600">
                        This form is disabled. If it is the registration form,
                        patients see a clear unavailable state. Published history
                        and existing submissions are preserved.
                      </p>
                    ) : null}

                    {!form.publishedVersion ? (
                      <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600">
                        Publish version {form.draftVersion?.versionNo ?? 1} to make
                        this form available. Drafts cannot receive submissions.
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-col items-end gap-3">
                    <div className="text-right text-xs text-slate-500">
                      {form.publishedVersion?.publishedAt ? (
                        <p>
                          Published{" "}
                          {formatDate(
                            form.publishedVersion.publishedAt,
                            ctx.clinicTimezone,
                          )}
                        </p>
                      ) : null}
                      {form.publishedVersion?.checksum ? (
                        <p className="mt-1 font-mono text-[10px] text-slate-400">
                          checksum {form.publishedVersion.checksum.slice(0, 12)}…
                        </p>
                      ) : null}
                    </div>
                    <FormRowActions
                      clinicSlug={ctx.clinicSlug}
                      formId={form.id}
                      canManage={canManage}
                      canPreview={Boolean(
                        form.draftVersion || form.publishedVersion,
                      )}
                      canDisable={
                        form.status !== "RETIRED" &&
                        Boolean(form.publishedVersion || form.draftVersion)
                      }
                      canMakeDefault={
                        Boolean(form.publishedVersion) &&
                        !form.isDefault &&
                        form.status === "PUBLISHED"
                      }
                    />
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      <section className="card mt-6 p-6">
        <h2 className="text-sm font-semibold text-slate-900">
          How versions work
        </h2>
        <div className="mt-3 grid gap-4 text-xs leading-5 text-slate-600 sm:grid-cols-3">
          <p>
            <span className="font-semibold text-slate-900">Draft.</span> Edits
            are saved to a separate draft version. You can leave and come back
            without exposing incomplete questions to patients.
          </p>
          <p>
            <span className="font-semibold text-slate-900">Publish.</span>{" "}
            Publishing freezes the draft as version v+1. The previous published
            version and every answer pinned to it stay unchanged at the database
            level.
          </p>
          <p>
            <span className="font-semibold text-slate-900">Register.</span> The
            registration link always renders the clinic&apos;s explicitly
            selected form, at its latest published version.
          </p>
        </div>
      </section>
    </>
  );
}

export default function FormsPage({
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
