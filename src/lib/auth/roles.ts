import { Permission, Role } from "@/generated/prisma/enums";
import { ForbiddenError } from "./errors";

/**
 * Default role capabilities, mirroring the ARCHITECTURE §4 role matrix.
 *
 * There are exactly two tenant roles:
 * - `CLINIC_MEMBER` is the single staff capability set. Every clinical and
 *   reception workflow lives here; job titles such as "Doctor" or "Nurse" are
 *   free-text labels and grant no extra permission.
 * - `CLINIC_OWNER` is a member plus clinic administration (staff, settings,
 *   subscription, branches, audit). It is a strict superset of the member set.
 * - `SUPER_ADMIN` is a platform role and gets no clinic or patient access.
 *
 * Membership-level explicit grants are added on top of these defaults by the
 * tenant resolver; they can add capabilities but never remove the checks.
 */

export type RoleKey = (typeof Role)[keyof typeof Role];
export type PermissionKey = (typeof Permission)[keyof typeof Permission];

const PLATFORM_PERMISSIONS: readonly PermissionKey[] = [
  Permission.PLATFORM_CLINIC_READ,
  Permission.PLATFORM_CLINIC_MANAGE,
  Permission.PLATFORM_PLAN_READ,
  Permission.PLATFORM_PLAN_MANAGE,
  Permission.PLATFORM_SUBSCRIPTION_READ,
  Permission.PLATFORM_SUBSCRIPTION_MANAGE,
  Permission.PLATFORM_BILLING_READ,
  Permission.PLATFORM_BILLING_MANAGE,
  Permission.PLATFORM_AUDIT_READ,
  Permission.PLATFORM_SETTINGS_MANAGE,
  Permission.SECURITY_READ,
];

/** The single staff capability set. Identical for doctors, nurses and staff. */
const CLINIC_MEMBER_PERMISSIONS: readonly PermissionKey[] = [
  Permission.CLINIC_READ,
  Permission.PATIENT_READ,
  Permission.PATIENT_CREATE,
  Permission.PATIENT_UPDATE,
  Permission.PATIENT_DELETE,
  Permission.MEDICAL_READ,
  Permission.MEDICAL_WRITE,
  Permission.INTAKE_READ,
  Permission.INTAKE_MANAGE,
  Permission.INTAKE_SUBMISSION_READ,
  Permission.INTAKE_SUBMISSION_REVIEW,
  Permission.CONSULTATION_READ,
  Permission.CONSULTATION_CREATE,
  Permission.CONSULTATION_AMEND,
  Permission.PROGRESS_READ,
  Permission.PROGRESS_WRITE,
  Permission.DOCUMENT_READ,
  Permission.DOCUMENT_UPLOAD,
  Permission.DOCUMENT_DELETE,
  Permission.APPOINTMENT_READ,
  Permission.APPOINTMENT_MANAGE,
  Permission.REPORT_READ,
  Permission.REPORT_EXPORT,
];

const CLINIC_OWNER_PERMISSIONS: readonly PermissionKey[] = [
  ...CLINIC_MEMBER_PERMISSIONS,
  Permission.CLINIC_PROFILE_MANAGE,
  Permission.CLINIC_STAFF_READ,
  Permission.CLINIC_STAFF_MANAGE,
  Permission.CLINIC_SETTINGS_READ,
  Permission.CLINIC_SETTINGS_MANAGE,
  Permission.CLINIC_SUBSCRIPTION_MANAGE,
  Permission.CLINIC_BRANCH_MANAGE,
  Permission.AUDIT_READ,
];

export const ROLE_PERMISSIONS: Readonly<
  Record<RoleKey, readonly PermissionKey[]>
> = Object.freeze({
  [Role.SUPER_ADMIN]: PLATFORM_PERMISSIONS,
  [Role.CLINIC_OWNER]: CLINIC_OWNER_PERMISSIONS,
  [Role.CLINIC_MEMBER]: CLINIC_MEMBER_PERMISSIONS,
});

export const ROLE_LABELS: Readonly<Record<RoleKey, string>> = Object.freeze({
  [Role.SUPER_ADMIN]: "Platform administrator",
  [Role.CLINIC_OWNER]: "Clinic owner",
  [Role.CLINIC_MEMBER]: "Clinic member",
});

export const ALL_ROLES: readonly RoleKey[] = Object.freeze([
  Role.SUPER_ADMIN,
  Role.CLINIC_OWNER,
  Role.CLINIC_MEMBER,
]);

export function isRoleKey(value: string): value is RoleKey {
  return (ALL_ROLES as readonly string[]).includes(value);
}

export function permissionsForRole(
  role: RoleKey | string | null | undefined,
): readonly PermissionKey[] {
  if (!role || !isRoleKey(role)) {
    return [];
  }
  return ROLE_PERMISSIONS[role];
}

export function roleHasPermission(
  role: RoleKey | string | null | undefined,
  permission: PermissionKey,
): boolean {
  return permissionsForRole(role).includes(permission);
}

/**
 * Pure role guard used by server-side route helpers and unit tests.
 * An unknown role never matches an allow-list.
 */
export function assertRoleAllowed(
  role: RoleKey | string | null | undefined,
  allowedRoles: readonly RoleKey[],
): void {
  if (!role || !isRoleKey(role) || !allowedRoles.includes(role)) {
    throw new ForbiddenError("Your role cannot perform this action.");
  }
}
