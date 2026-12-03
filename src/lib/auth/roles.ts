import { Permission, Role } from "@/generated/prisma/enums";
import { ForbiddenError } from "./errors";

/**
 * Default role capabilities, mirroring the ARCHITECTURE §4 role matrix.
 *
 * Rules encoded here:
 * - super_admin is a platform role and gets no patient/clinical access.
 * - Phase 4 explicitly grants owners/admins full patient-profile read. Medical
 *   writes stay a clinician/administrator capability; nurses can read medical
 *   history but can never write it (personal demographics are guarded
 *   separately in the patients service).
 * - Nurses never inherit doctor permissions or consultation rights.
 * - Membership-level explicit grants are added on top of these defaults by the
 *   tenant resolver; they can add capabilities but never remove the checks.
 *
 * Assignment-scoped reads (e.g. nurse reading only assigned patients) are not
 * represented as coarse permissions yet; Phase 4 follows the explicit module
 * requirement that nurses can read the patient profile but cannot write medical
 * history or consultations.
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

const CLINIC_OWNER_PERMISSIONS: readonly PermissionKey[] = [
  Permission.CLINIC_READ,
  Permission.CLINIC_PROFILE_MANAGE,
  Permission.CLINIC_STAFF_READ,
  Permission.CLINIC_STAFF_MANAGE,
  Permission.CLINIC_SETTINGS_READ,
  Permission.CLINIC_SETTINGS_MANAGE,
  Permission.CLINIC_SUBSCRIPTION_MANAGE,
  Permission.CLINIC_BRANCH_MANAGE,
  Permission.PATIENT_READ,
  Permission.PATIENT_DELETE,
  Permission.MEDICAL_READ,
  Permission.INTAKE_READ,
  Permission.INTAKE_MANAGE,
  Permission.INTAKE_SUBMISSION_READ,
  Permission.CONSULTATION_READ,
  Permission.PROGRESS_READ,
  Permission.DOCUMENT_READ,
  Permission.REPORT_READ,
  Permission.REPORT_EXPORT,
  Permission.AUDIT_READ,
];

const CLINIC_ADMIN_PERMISSIONS: readonly PermissionKey[] = [
  Permission.CLINIC_READ,
  Permission.CLINIC_STAFF_READ,
  Permission.CLINIC_STAFF_MANAGE,
  Permission.CLINIC_SETTINGS_READ,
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
  Permission.PROGRESS_READ,
  Permission.DOCUMENT_READ,
  Permission.DOCUMENT_UPLOAD,
  Permission.DOCUMENT_DELETE,
  Permission.APPOINTMENT_READ,
  Permission.APPOINTMENT_MANAGE,
  Permission.REPORT_READ,
  Permission.REPORT_EXPORT,
];

const DOCTOR_PERMISSIONS: readonly PermissionKey[] = [
  Permission.CLINIC_READ,
  Permission.PATIENT_READ,
  Permission.PATIENT_UPDATE,
  Permission.MEDICAL_READ,
  Permission.MEDICAL_WRITE,
  Permission.INTAKE_READ,
  Permission.INTAKE_SUBMISSION_READ,
  Permission.CONSULTATION_READ,
  Permission.CONSULTATION_CREATE,
  Permission.CONSULTATION_AMEND,
  Permission.PROGRESS_READ,
  Permission.PROGRESS_WRITE,
  Permission.DOCUMENT_READ,
  Permission.DOCUMENT_UPLOAD,
  Permission.APPOINTMENT_READ,
  Permission.REPORT_READ,
  Permission.REPORT_EXPORT,
];

const NURSE_PERMISSIONS: readonly PermissionKey[] = [
  Permission.CLINIC_READ,
  Permission.PATIENT_READ,
  Permission.PATIENT_CREATE,
  Permission.PATIENT_UPDATE,
  Permission.MEDICAL_READ,
  Permission.INTAKE_READ,
  Permission.PROGRESS_WRITE,
  Permission.DOCUMENT_UPLOAD,
  Permission.APPOINTMENT_READ,
];

export const ROLE_PERMISSIONS: Readonly<
  Record<RoleKey, readonly PermissionKey[]>
> = Object.freeze({
  [Role.SUPER_ADMIN]: PLATFORM_PERMISSIONS,
  [Role.CLINIC_OWNER]: CLINIC_OWNER_PERMISSIONS,
  [Role.CLINIC_ADMIN]: CLINIC_ADMIN_PERMISSIONS,
  [Role.DOCTOR]: DOCTOR_PERMISSIONS,
  [Role.NURSE]: NURSE_PERMISSIONS,
});

export const ROLE_LABELS: Readonly<Record<RoleKey, string>> = Object.freeze({
  [Role.SUPER_ADMIN]: "Platform administrator",
  [Role.CLINIC_OWNER]: "Clinic owner",
  [Role.CLINIC_ADMIN]: "Clinic administrator",
  [Role.DOCTOR]: "Doctor",
  [Role.NURSE]: "Nurse / assistant",
});

export const ALL_ROLES: readonly RoleKey[] = Object.freeze([
  Role.SUPER_ADMIN,
  Role.CLINIC_OWNER,
  Role.CLINIC_ADMIN,
  Role.DOCTOR,
  Role.NURSE,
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
