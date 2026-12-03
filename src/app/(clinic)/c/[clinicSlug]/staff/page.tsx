import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/dashboard/page-header";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { AddStaffForm } from "@/components/clinics/add-staff-form";
import { StaffStatusAction } from "@/components/clinics/staff-status-action";
import { loadTenantContext } from "@/lib/auth/page-context";
import { isAuthError } from "@/lib/auth/errors";
import { Permission } from "@/generated/prisma/enums";
import { listStaff, type StaffMember } from "@/modules/clinics/service";
import { staffRoleOptionsFor, STAFF_ROLE_LABELS } from "@/modules/clinics/schemas";

export const metadata: Metadata = { title: "Staff" };

function formatDate(date: Date | null, timezone: string): string {
  if (!date) {
    return "—";
  }
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeZone: timezone,
  }).format(date);
}

async function Content({ params }: { params: Promise<{ clinicSlug: string }> }) {
  const { clinicSlug } = await params;
  const result = await loadTenantContext(clinicSlug);
  if (!result.ok) {
    return <TenantAccessError error={result.error} />;
  }

  const { ctx } = result;

  let staff: StaffMember[];
  try {
    staff = await listStaff(ctx);
  } catch (error) {
    if (isAuthError(error)) {
      return <TenantAccessError error={error} />;
    }
    throw error;
  }

  const canManage = ctx.permissions.includes(Permission.CLINIC_STAFF_MANAGE);
  const roleOptions = staffRoleOptionsFor(ctx.role);
  const activeCount = staff.filter((member) => member.status === "ACTIVE").length;

  return (
    <>
      <PageHeader
        eyebrow={ctx.clinicName}
        title="Staff"
        description="Manage who can sign in to this clinic and what role they hold. Nurses and assistants never inherit doctor permissions automatically."
      />

      <section className="card mt-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Clinic members
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {staff.length} member{staff.length === 1 ? "" : "s"} ·{" "}
              {activeCount} active
            </p>
          </div>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
            Role-based access enforced server-side
          </span>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
            <thead>
              <tr className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Role</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Added</th>
                {canManage ? <th className="py-2 text-right">Access</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staff.map((member) => (
                <tr key={member.membershipId}>
                  <td className="py-3 pr-4">
                    <p className="font-medium text-slate-900">
                      {member.fullName}
                      {member.isOwner ? (
                        <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-700 uppercase">
                          Owner
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-slate-500">{member.email}</p>
                    {member.jobTitle ? (
                      <p className="text-xs text-slate-400">{member.jobTitle}</p>
                    ) : null}
                  </td>
                  <td className="py-3 pr-4 text-slate-700">
                    {STAFF_ROLE_LABELS[member.role] ?? member.role}
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        member.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-700"
                          : member.status === "SUSPENDED"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {member.status.toLowerCase()}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-500">
                    {formatDate(member.createdAt, ctx.clinicTimezone)}
                  </td>
                  {canManage ? (
                    <td className="py-3 text-right">
                      <StaffStatusAction
                        clinicSlug={ctx.clinicSlug}
                        membershipId={member.membershipId}
                        status={member.status}
                        disabledReason={
                          member.isOwner
                            ? "Owner access"
                            : member.userId === ctx.userId
                              ? "Your access"
                              : undefined
                        }
                      />
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {staff.length === 0 ? (
          <div className="mt-5 rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center">
            <p className="text-sm font-medium text-slate-700">No staff yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Add the first staff member using the form below.
            </p>
          </div>
        ) : null}
      </section>

      {canManage && roleOptions.length > 0 ? (
        <AddStaffForm clinicSlug={ctx.clinicSlug} roleOptions={roleOptions} />
      ) : (
        <section className="card mt-6 p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Staff changes are restricted
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Your role can view the staff directory but cannot add or suspend
            members. Ask the clinic owner if access needs to change.
          </p>
        </section>
      )}
    </>
  );
}

export default function StaffPage({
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
