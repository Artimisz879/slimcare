import { describe, expect, it } from "vitest";
import { Permission, Role } from "@/generated/prisma/enums";
import { ForbiddenError } from "@/lib/auth/errors";
import {
  ALL_ROLES,
  assertRoleAllowed,
  permissionsForRole,
  roleHasPermission,
} from "@/lib/auth/roles";

describe("role guard matrix", () => {
  it("gives super_admin platform capabilities but no clinical access", () => {
    expect(roleHasPermission(Role.SUPER_ADMIN, Permission.PLATFORM_CLINIC_MANAGE)).toBe(
      true,
    );
    expect(roleHasPermission(Role.SUPER_ADMIN, Permission.PLATFORM_AUDIT_READ)).toBe(
      true,
    );
    expect(roleHasPermission(Role.SUPER_ADMIN, Permission.PATIENT_READ)).toBe(false);
    expect(roleHasPermission(Role.SUPER_ADMIN, Permission.MEDICAL_READ)).toBe(false);
    expect(roleHasPermission(Role.SUPER_ADMIN, Permission.CLINIC_READ)).toBe(false);
  });

  it("lets clinic_owner manage the clinic and staff but not practise clinically", () => {
    expect(
      roleHasPermission(Role.CLINIC_OWNER, Permission.CLINIC_PROFILE_MANAGE),
    ).toBe(true);
    expect(roleHasPermission(Role.CLINIC_OWNER, Permission.CLINIC_STAFF_MANAGE)).toBe(
      true,
    );
    expect(
      roleHasPermission(Role.CLINIC_OWNER, Permission.CLINIC_SUBSCRIPTION_MANAGE),
    ).toBe(true);
    expect(roleHasPermission(Role.CLINIC_OWNER, Permission.PATIENT_READ)).toBe(true);
    expect(roleHasPermission(Role.CLINIC_OWNER, Permission.PATIENT_CREATE)).toBe(
      false,
    );
    expect(roleHasPermission(Role.CLINIC_OWNER, Permission.PATIENT_DELETE)).toBe(
      true,
    );
    expect(roleHasPermission(Role.CLINIC_OWNER, Permission.MEDICAL_READ)).toBe(true);
    expect(roleHasPermission(Role.CLINIC_OWNER, Permission.MEDICAL_WRITE)).toBe(false);
    expect(
      roleHasPermission(Role.CLINIC_OWNER, Permission.CONSULTATION_CREATE),
    ).toBe(false);
  });

  it("lets clinic_admin run reception workflows without clinical or owner rights", () => {
    expect(roleHasPermission(Role.CLINIC_ADMIN, Permission.PATIENT_CREATE)).toBe(true);
    expect(roleHasPermission(Role.CLINIC_ADMIN, Permission.PATIENT_UPDATE)).toBe(true);
    expect(
      roleHasPermission(Role.CLINIC_ADMIN, Permission.INTAKE_SUBMISSION_REVIEW),
    ).toBe(true);
    expect(roleHasPermission(Role.CLINIC_ADMIN, Permission.CLINIC_STAFF_MANAGE)).toBe(
      true,
    );
    expect(
      roleHasPermission(Role.CLINIC_ADMIN, Permission.CLINIC_SUBSCRIPTION_MANAGE),
    ).toBe(false);
    expect(roleHasPermission(Role.CLINIC_ADMIN, Permission.MEDICAL_READ)).toBe(true);
    expect(roleHasPermission(Role.CLINIC_ADMIN, Permission.MEDICAL_WRITE)).toBe(true);
    expect(roleHasPermission(Role.CLINIC_ADMIN, Permission.PATIENT_DELETE)).toBe(true);
    expect(roleHasPermission(Role.CLINIC_ADMIN, Permission.AUDIT_READ)).toBe(false);
  });

  it("gives doctors clinical write access without staff administration", () => {
    expect(roleHasPermission(Role.DOCTOR, Permission.MEDICAL_READ)).toBe(true);
    expect(roleHasPermission(Role.DOCTOR, Permission.MEDICAL_WRITE)).toBe(true);
    expect(roleHasPermission(Role.DOCTOR, Permission.CONSULTATION_CREATE)).toBe(true);
    expect(roleHasPermission(Role.DOCTOR, Permission.CONSULTATION_AMEND)).toBe(true);
    expect(roleHasPermission(Role.DOCTOR, Permission.CLINIC_STAFF_MANAGE)).toBe(false);
    expect(roleHasPermission(Role.DOCTOR, Permission.PLATFORM_CLINIC_MANAGE)).toBe(
      false,
    );
    expect(roleHasPermission(Role.DOCTOR, Permission.PATIENT_CREATE)).toBe(false);
  });

  it("keeps nurses to intake/measurement work with no doctor inheritance", () => {
    expect(roleHasPermission(Role.NURSE, Permission.PATIENT_CREATE)).toBe(true);
    expect(roleHasPermission(Role.NURSE, Permission.PATIENT_UPDATE)).toBe(true);
    expect(roleHasPermission(Role.NURSE, Permission.PROGRESS_WRITE)).toBe(true);
    expect(roleHasPermission(Role.NURSE, Permission.DOCUMENT_UPLOAD)).toBe(true);
    expect(roleHasPermission(Role.NURSE, Permission.MEDICAL_READ)).toBe(true);
    expect(roleHasPermission(Role.NURSE, Permission.MEDICAL_WRITE)).toBe(false);
    expect(roleHasPermission(Role.NURSE, Permission.CONSULTATION_READ)).toBe(false);
    expect(
      roleHasPermission(Role.NURSE, Permission.INTAKE_SUBMISSION_REVIEW),
    ).toBe(false);
    expect(roleHasPermission(Role.NURSE, Permission.CLINIC_STAFF_MANAGE)).toBe(false);
  });

  it("returns no permissions for unknown or missing roles", () => {
    expect(permissionsForRole("SUPERUSER")).toEqual([]);
    expect(permissionsForRole(null)).toEqual([]);
    expect(roleHasPermission(undefined, Permission.PATIENT_READ)).toBe(false);
  });

  it("contains only known permission keys for every role", () => {
    const valid = new Set(Object.values(Permission));
    for (const role of ALL_ROLES) {
      for (const permission of permissionsForRole(role)) {
        expect(valid.has(permission)).toBe(true);
      }
    }
  });
});

describe("assertRoleAllowed", () => {
  it("accepts an allow-listed role", () => {
    expect(() =>
      assertRoleAllowed(Role.CLINIC_OWNER, [Role.CLINIC_OWNER, Role.CLINIC_ADMIN]),
    ).not.toThrow();
  });

  it("rejects a role outside the allow-list", () => {
    expect(() =>
      assertRoleAllowed(Role.NURSE, [Role.CLINIC_OWNER, Role.CLINIC_ADMIN]),
    ).toThrow(ForbiddenError);
  });

  it("rejects unknown and missing roles", () => {
    expect(() => assertRoleAllowed("SUPERUSER", [Role.SUPER_ADMIN])).toThrow(
      ForbiddenError,
    );
    expect(() => assertRoleAllowed(null, [Role.SUPER_ADMIN])).toThrow(
      ForbiddenError,
    );
  });
});
