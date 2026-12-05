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

  it("gives every tenant member the full clinical and reception capability set", () => {
    const clinical = [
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
    ] as const;

    for (const permission of clinical) {
      expect(roleHasPermission(Role.CLINIC_MEMBER, permission)).toBe(true);
    }
  });

  it("keeps administration away from tenant members", () => {
    const admin = [
      Permission.CLINIC_PROFILE_MANAGE,
      Permission.CLINIC_STAFF_READ,
      Permission.CLINIC_STAFF_MANAGE,
      Permission.CLINIC_SETTINGS_READ,
      Permission.CLINIC_SETTINGS_MANAGE,
      Permission.CLINIC_SUBSCRIPTION_MANAGE,
      Permission.CLINIC_BRANCH_MANAGE,
      Permission.AUDIT_READ,
    ] as const;

    for (const permission of admin) {
      expect(roleHasPermission(Role.CLINIC_MEMBER, permission)).toBe(false);
    }
    expect(roleHasPermission(Role.CLINIC_MEMBER, Permission.PLATFORM_CLINIC_MANAGE)).toBe(
      false,
    );
  });

  it("makes the clinic owner a strict superset of a member plus clinic administration", () => {
    for (const permission of permissionsForRole(Role.CLINIC_MEMBER)) {
      expect(roleHasPermission(Role.CLINIC_OWNER, permission)).toBe(true);
    }

    expect(
      roleHasPermission(Role.CLINIC_OWNER, Permission.CLINIC_PROFILE_MANAGE),
    ).toBe(true);
    expect(roleHasPermission(Role.CLINIC_OWNER, Permission.CLINIC_STAFF_MANAGE)).toBe(
      true,
    );
    expect(
      roleHasPermission(Role.CLINIC_OWNER, Permission.CLINIC_SUBSCRIPTION_MANAGE),
    ).toBe(true);
    expect(roleHasPermission(Role.CLINIC_OWNER, Permission.AUDIT_READ)).toBe(true);
    expect(roleHasPermission(Role.CLINIC_OWNER, Permission.MEDICAL_WRITE)).toBe(true);
    expect(
      roleHasPermission(Role.CLINIC_OWNER, Permission.CONSULTATION_CREATE),
    ).toBe(true);
    expect(roleHasPermission(Role.CLINIC_OWNER, Permission.PLATFORM_CLINIC_MANAGE)).toBe(
      false,
    );
  });

  it("exposes exactly three system roles", () => {
    expect(ALL_ROLES).toEqual([
      Role.SUPER_ADMIN,
      Role.CLINIC_OWNER,
      Role.CLINIC_MEMBER,
    ]);
  });

  it("returns no permissions for unknown or missing roles", () => {
    expect(permissionsForRole("SUPERUSER")).toEqual([]);
    expect(permissionsForRole("CLINIC_ADMIN")).toEqual([]);
    expect(permissionsForRole("DOCTOR")).toEqual([]);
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
      assertRoleAllowed(Role.CLINIC_OWNER, [Role.CLINIC_OWNER, Role.CLINIC_MEMBER]),
    ).not.toThrow();
    expect(() =>
      assertRoleAllowed(Role.CLINIC_MEMBER, [Role.CLINIC_OWNER, Role.CLINIC_MEMBER]),
    ).not.toThrow();
  });

  it("rejects a role outside the allow-list", () => {
    expect(() =>
      assertRoleAllowed(Role.CLINIC_MEMBER, [Role.CLINIC_OWNER]),
    ).toThrow(ForbiddenError);
    expect(() =>
      assertRoleAllowed(Role.SUPER_ADMIN, [Role.CLINIC_OWNER, Role.CLINIC_MEMBER]),
    ).toThrow(ForbiddenError);
  });

  it("rejects unknown and missing roles", () => {
    expect(() => assertRoleAllowed("SUPERUSER", [Role.SUPER_ADMIN])).toThrow(
      ForbiddenError,
    );
    expect(() => assertRoleAllowed("NURSE", [Role.CLINIC_MEMBER])).toThrow(
      ForbiddenError,
    );
    expect(() => assertRoleAllowed(null, [Role.SUPER_ADMIN])).toThrow(
      ForbiddenError,
    );
  });
});
