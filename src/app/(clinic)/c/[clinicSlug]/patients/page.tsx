import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Permission } from "@/generated/prisma/enums";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { hasPermission } from "@/lib/auth/guards";
import { loadTenantContext } from "@/lib/auth/page-context";
import {
  PATIENT_DIRECTORY_PAGE_SIZES,
  patientDirectoryQuerySchema,
} from "@/modules/patients/schemas";
import { canCreatePatient, listPatients } from "@/modules/patients/service";

export const metadata: Metadata = { title: "Patients" };

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  DRAFT: { label: "Draft", className: "bg-slate-100 text-slate-600" },
  SUBMITTED: { label: "Submitted", className: "bg-brand-50 text-brand-700" },
  UNDER_REVIEW: { label: "Under review", className: "bg-amber-50 text-amber-700" },
  REVIEWED: { label: "Reviewed", className: "bg-emerald-50 text-emerald-700" },
  REQUIRES_INFO: { label: "Needs information", className: "bg-rose-50 text-rose-700" },
};

const SORT_COLUMNS: Array<{
  key: "code" | "name" | "phone" | "registered" | "status";
  label: string;
}> = [
  { key: "name", label: "Patient" },
  { key: "phone", label: "Phone" },
  { key: "registered", label: "Registered" },
  { key: "status", label: "Status" },
];

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function formatDate(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeZone: timezone,
  }).format(date);
}

function directoryHref(
  clinicSlug: string,
  query: {
    q: string;
    status: string;
    archived: string;
    page: number;
    pageSize: number;
    sort: string;
    dir: string;
  },
  overrides: Record<string, string | number> = {},
): string {
  const params = new URLSearchParams();
  const merged = { ...query, ...overrides };
  if (merged.q) params.set("q", String(merged.q));
  if (merged.status) params.set("status", String(merged.status));
  if (merged.archived !== "active") params.set("archived", String(merged.archived));
  if (merged.page !== 1) params.set("page", String(merged.page));
  if (merged.pageSize !== 10) params.set("pageSize", String(merged.pageSize));
  if (merged.sort !== "registered") params.set("sort", String(merged.sort));
  if (merged.dir !== "desc") params.set("dir", String(merged.dir));
  const qs = params.toString();
  return `/c/${clinicSlug}/patients${qs ? `?${qs}` : ""}`;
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
  const result = await loadTenantContext(clinicSlug);
  if (!result.ok) {
    return <TenantAccessError error={result.error} />;
  }

  const { ctx } = result;
  const parsed = patientDirectoryQuerySchema.safeParse({
    q: first(raw.q) ?? "",
    status: first(raw.status) ?? "",
    archived: first(raw.archived) ?? "active",
    page: first(raw.page) ?? 1,
    pageSize: first(raw.pageSize) ?? 10,
    sort: first(raw.sort) ?? "registered",
    dir: first(raw.dir) ?? "desc",
  });
  const query = parsed.success ? parsed.data : patientDirectoryQuerySchema.parse({});
  const directory = await listPatients(ctx, query);
  const canCreate = canCreatePatient(ctx);

  const current = {
    q: query.q,
    status: query.status,
    archived: query.archived,
    page: query.page,
    pageSize: query.pageSize,
    sort: query.sort,
    dir: query.dir,
  };

  const firstRow = directory.total === 0 ? 0 : (directory.page - 1) * directory.pageSize + 1;
  const lastRow = Math.min(directory.page * directory.pageSize, directory.total);

  return (
    <>
      <PageHeader
        eyebrow={ctx.clinicName}
        title="Patients"
        description="Search this clinic's patient directory. Every row and every query is scoped to your clinic on the server."
        actions={
          canCreate ? (
            <Link href={`/c/${ctx.clinicSlug}/patients/new`} className="btn-primary !w-auto">
              Create patient
            </Link>
          ) : null
        }
      />

      <section className="card mt-6 p-5">
        <form method="get" action={`/c/${ctx.clinicSlug}/patients`} className="grid gap-3 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <label htmlFor="patient-search" className="field-label">
              Search
            </label>
            <input
              id="patient-search"
              name="q"
              type="search"
              defaultValue={query.q}
              placeholder="Name, phone or patient code"
              className="field-input"
            />
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="patient-status" className="field-label">
              Status
            </label>
            <select
              id="patient-status"
              name="status"
              defaultValue={query.status}
              className="field-input"
            >
              <option value="">All statuses</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="UNDER_REVIEW">Under review</option>
              <option value="REVIEWED">Reviewed</option>
              <option value="REQUIRES_INFO">Needs information</option>
              <option value="DRAFT">Draft</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="patient-archived" className="field-label">
              Records
            </label>
            <select
              id="patient-archived"
              name="archived"
              defaultValue={query.archived}
              className="field-input"
            >
              <option value="active">Active only</option>
              <option value="archived">Archived only</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="patient-pageSize" className="field-label">
              Rows
            </label>
            <select
              id="patient-pageSize"
              name="pageSize"
              defaultValue={String(query.pageSize)}
              className="field-input"
            >
              {PATIENT_DIRECTORY_PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>
          <input type="hidden" name="sort" value={query.sort} />
          <input type="hidden" name="dir" value={query.dir} />
          <div className="flex items-end gap-2 lg:col-span-1">
            <button type="submit" className="btn-primary !w-auto">
              Apply
            </button>
          </div>
          {query.q || query.status || query.archived === "archived" ? (
            <div className="lg:col-span-12">
              <Link
                href={`/c/${ctx.clinicSlug}/patients`}
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                Clear search and filters
              </Link>
            </div>
          ) : null}
        </form>
      </section>

      <section className="card mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {query.archived === "archived" ? "Archived patients" : "Patient directory"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {directory.total} record{directory.total === 1 ? "" : "s"}
              {directory.total > 0 ? ` · showing ${firstRow}–${lastRow}` : ""}
            </p>
          </div>
          <p className="text-xs text-slate-500">
            Clinic {ctx.clinicName}
          </p>
        </div>

        {directory.rows.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <p className="text-sm font-medium text-slate-700">
              {query.q || query.status || query.archived === "archived"
                ? "No patients match these filters"
                : "No patients yet"}
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-slate-500">
              {query.archived === "archived"
                ? "Archived records appear here and remain readable from a direct profile link."
                : "Patients created by public registration or by staff will appear here. You can also create a walk-in patient manually."}
            </p>
            {canCreate && !query.q && !query.status && query.archived === "active" ? (
              <Link
                href={`/c/${ctx.clinicSlug}/patients/new`}
                className="btn-secondary mt-4 !w-auto"
              >
                Create the first patient
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50/70 text-xs text-slate-500 uppercase">
                <tr>
                  {SORT_COLUMNS.map((column) => {
                    const active = query.sort === column.key;
                    const nextDir = active && query.dir === "asc" ? "desc" : "asc";
                    return (
                      <th key={column.key} scope="col" className="px-5 py-3 font-semibold">
                        <Link
                          href={directoryHref(ctx.clinicSlug, current, {
                            sort: column.key,
                            dir: nextDir,
                            page: 1,
                          })}
                          className={active ? "text-brand-700" : "hover:text-slate-800"}
                        >
                          {column.label}
                          {active ? (query.dir === "asc" ? " ↑" : " ↓") : ""}
                        </Link>
                      </th>
                    );
                  })}
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Last consultation
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {directory.rows.map((patient) => {
                  const status = STATUS_STYLES[patient.registrationStatus] ?? STATUS_STYLES.DRAFT;
                  return (
                    <tr key={patient.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/c/${ctx.clinicSlug}/patients/${patient.id}?tab=overview`}
                          className="font-semibold text-slate-900 hover:text-brand-700"
                        >
                          {patient.fullName}
                        </Link>
                        <p className="mt-0.5 font-mono text-xs text-slate-500">
                          {patient.patientCode}
                          {patient.archivedAt ? (
                            <span className="ml-2 rounded-full bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-slate-600 uppercase">
                              Archived
                            </span>
                          ) : null}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">
                        {patient.phone ?? "—"}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">
                        {formatDate(patient.createdAt, ctx.clinicTimezone)}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${status.className}`}
                        >
                          {status.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">
                        {patient.lastConsultation ? (
                          <span>
                            {formatDate(patient.lastConsultation.consultationDate, ctx.clinicTimezone)}
                            <span className="block text-xs text-slate-400">
                              {patient.lastConsultation.doctorName}
                            </span>
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href={`/c/${ctx.clinicSlug}/patients/${patient.id}?tab=overview`}
                          className="text-xs font-semibold text-brand-700 hover:text-brand-800"
                        >
                          Open
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {directory.totalPages > 1 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
            <p className="text-xs text-slate-500">
              Page {directory.page} of {directory.totalPages}
            </p>
            <div className="flex items-center gap-2">
              {directory.page > 1 ? (
                <Link
                  href={directoryHref(ctx.clinicSlug, current, { page: directory.page - 1 })}
                  className="btn-secondary !px-3 !py-2 text-xs"
                >
                  Previous
                </Link>
              ) : (
                <span className="btn-secondary !px-3 !py-2 text-xs opacity-50">Previous</span>
              )}
              {directory.page < directory.totalPages ? (
                <Link
                  href={directoryHref(ctx.clinicSlug, current, { page: directory.page + 1 })}
                  className="btn-secondary !px-3 !py-2 text-xs"
                >
                  Next
                </Link>
              ) : (
                <span className="btn-secondary !px-3 !py-2 text-xs opacity-50">Next</span>
              )}
            </div>
          </div>
        ) : null}
      </section>

      {!hasPermission(ctx, Permission.PATIENT_READ) ? (
        <p className="mt-4 text-xs text-rose-600">
          Your role does not have patient read access.
        </p>
      ) : null}
    </>
  );
}

export default function PatientsPage({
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
