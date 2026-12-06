import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { PageHeader } from "@/components/dashboard/page-header";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { AddStaffForm } from "@/components/clinics/add-staff-form";
import { StaffStatusAction } from "@/components/clinics/staff-status-action";
import { StaffPasswordReset } from "@/components/clinics/staff-password-reset";
import { loadTenantContext } from "@/lib/auth/page-context";
import { isAuthError } from "@/lib/auth/errors";
import { Permission } from "@/generated/prisma/enums";
import { listStaff, type StaffMember } from "@/modules/clinics/service";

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

function StatusBadge({ status }: { status: string }) {
  const styles =
    status === "ACTIVE"
      ? "bg-emerald-50 text-emerald-700"
      : status === "SUSPENDED"
        ? "bg-slate-100 text-slate-600"
        : "bg-slate-100 text-slate-600";
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${styles}`}
    >
      {status === "SUSPENDED" ? "Archived" : status.toLowerCase()}
    </span>
  );
}

function StaffTable({
  members,
  clinicSlug,
  clinicTimezone,
  actorUserId,
  canManage,
}: {
  members: StaffMember[];
  clinicSlug: string;
  clinicTimezone: string;
  actorUserId: string;
  canManage: boolean;
}) {
  return (
    <div className="mt-5 overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
        <thead>
          <tr className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            <th className="py-2 pr-4">Member</th>
            <th className="py-2 pr-4">Job title</th>
            <th className="py-2 pr-4">Status</th>
            <th className="py-2 pr-4">Added</th>
            {canManage ? <th className="py-2 text-right">Access</th> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {members.map((member) => (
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
              </td>
              <td className="py-3 pr-4 text-slate-700">
                {member.jobTitle ?? "—"}
              </td>
              <td className="py-3 pr-4">
                <StatusBadge status={member.status} />
              </td>
              <td className="py-3 pr-4 text-xs text-slate-500">
                {formatDate(member.createdAt, clinicTimezone)}
              </td>
              {canManage ? (
                <td className="py-3 text-right">
                  <StaffPasswordReset
                    clinicSlug={clinicSlug}
                    membershipId={member.membershipId}
                    staffName={member.fullName}
                    disabledReason={
                      member.isOwner || member.userId === actorUserId
                        ? "self"
                        : undefined
                    }
                  />
                  <StaffStatusAction
                    clinicSlug={clinicSlug}
                    membershipId={member.membershipId}
                    status={member.status}
                    disabledReason={
                      member.isOwner
                        ? "Owner access"
                        : member.userId === actorUserId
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
  );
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
  const active = staff.filter((member) => member.status === "ACTIVE");
  const archived = staff.filter((member) => member.status === "SUSPENDED");

  return (
    <>
      <PageHeader
        eyebrow={ctx.clinicName}
        title="Staff"
        description="Everyone here shares the same clinic permissions. Job titles are labels only; only the clinic owner can add, suspend or restore a member."
      />

      <section className="card mt-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Active members
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {active.length} active member{active.length === 1 ? "" : "s"}
            </p>
          </div>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">
            Same permissions for every member
          </span>
        </div>

        {active.length > 0 ? (
          <StaffTable
            members={active}
            clinicSlug={ctx.clinicSlug}
            clinicTimezone={ctx.clinicTimezone}
            actorUserId={ctx.userId}
            canManage={canManage}
          />
        ) : (
          <div className="mt-5 rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center">
            <p className="text-sm font-medium text-slate-700">No active staff</p>
            <p className="mt-1 text-xs text-slate-500">
              Add the first staff member using the form below.
            </p>
          </div>
        )}
      </section>

      {archived.length > 0 ? (
        <section className="card mt-6 p-6">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Archived</h2>
            <p className="mt-1 text-xs text-slate-500">
              Suspended members keep all their records. Restore access to let
              them sign in again.
            </p>
          </div>
          <StaffTable
            members={archived}
            clinicSlug={ctx.clinicSlug}
            clinicTimezone={ctx.clinicTimezone}
            actorUserId={ctx.userId}
            canManage={canManage}
          />
        </section>
      ) : null}

      {canManage ? (
        <AddStaffForm clinicSlug={ctx.clinicSlug} />
      ) : (
        <section className="card mt-6 p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Staff changes are owner-only
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Only the clinic owner can add, suspend or restore staff accounts.
            Ask the owner if access needs to change.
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
