import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MembershipStatus, Permission, Role, UserStatus } from "@/generated/prisma/enums";
import prisma from "@/lib/database";
import { hashPassword } from "@/lib/auth/password";
import { generateToken, hashToken } from "@/lib/auth/token";
import {
  createSession,
  findValidSession,
  type AuthContext,
} from "@/lib/auth/session";
import {
  ensureResourceClinic,
  requirePermission,
  requireRoleFromContext,
  resolveTenantContext,
  type TenantContext,
} from "@/lib/auth/guards";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";
import {
  confirmPasswordReset,
  login,
  requestPasswordReset,
} from "@/modules/authentication/service";

/**
 * Real-database integration coverage (127.0.0.1:5433 via DATABASE_URL).
 * Creates two synthetic clinics and verifies that a session for one clinic
 * cannot resolve tenant context for the other.
 */

const TEST_PASSWORD = "Integration-Pass-123";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

let clinicA: { id: string; slug: string };
let clinicB: { id: string; slug: string };
let ownerA: { id: string; email: string };
let staffB: { id: string; email: string };
let doctorA: { id: string; email: string };

const createdUserIds: string[] = [];
const createdClinicIds: string[] = [];
const createdEmails: string[] = [];

function requireOk<T extends { ok: boolean }>(
  result: T,
): asserts result is T & { ok: true } {
  if (!result.ok) {
    throw new Error(`Expected success, received ${JSON.stringify(result)}`);
  }
}

async function authFor(token: string): Promise<AuthContext> {
  const auth = await findValidSession(token);
  if (!auth) {
    throw new Error("Expected a valid session");
  }
  return auth;
}

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;

  const roleIds = new Map<Role, string>();
  const roleNames: Array<[Role, string]> = [
    [Role.SUPER_ADMIN, "Platform administrator"],
    [Role.CLINIC_OWNER, "Clinic owner"],
    [Role.CLINIC_MEMBER, "Clinic administrator"],
    [Role.CLINIC_MEMBER, "Doctor"],
    [Role.CLINIC_MEMBER, "Nurse / assistant"],
  ];

  for (const [key, name] of roleNames) {
    const role = await prisma.roleDefinition.upsert({
      where: { key },
      update: {},
      create: { key, name, isSystem: true },
    });
    roleIds.set(key, role.id);
  }

  const clinicARecord = await prisma.clinic.create({
    data: {
      name: `Auth Test Clinic A ${suffix}`,
      slug: `auth-test-a-${suffix}`,
      status: "ACTIVE",
      timezone: "Asia/Kuala_Lumpur",
    },
  });
  const clinicBRecord = await prisma.clinic.create({
    data: {
      name: `Auth Test Clinic B ${suffix}`,
      slug: `auth-test-b-${suffix}`,
      status: "ACTIVE",
      timezone: "Asia/Kuala_Lumpur",
    },
  });
  clinicA = { id: clinicARecord.id, slug: clinicARecord.slug };
  clinicB = { id: clinicBRecord.id, slug: clinicBRecord.slug };
  createdClinicIds.push(clinicA.id, clinicB.id);

  const passwordHash = await hashPassword(TEST_PASSWORD, 4);

  const ownerARecord = await prisma.user.create({
    data: {
      email: `owner-a-${suffix}@example.test`,
      fullName: "Owner A",
      passwordHash,
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
  });
  const staffBRecord = await prisma.user.create({
    data: {
      email: `staff-b-${suffix}@example.test`,
      fullName: "Staff B",
      passwordHash,
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
  });
  const doctorARecord = await prisma.user.create({
    data: {
      email: `doctor-a-${suffix}@example.test`,
      fullName: "Doctor A",
      passwordHash,
      status: UserStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
  });

  ownerA = { id: ownerARecord.id, email: ownerARecord.email };
  staffB = { id: staffBRecord.id, email: staffBRecord.email };
  doctorA = { id: doctorARecord.id, email: doctorARecord.email };
  createdUserIds.push(ownerA.id, staffB.id, doctorA.id);
  createdEmails.push(ownerA.email, staffB.email, doctorA.email);

  await prisma.clinicMembership.create({
    data: {
      clinicId: clinicA.id,
      userId: ownerA.id,
      roleId: roleIds.get(Role.CLINIC_OWNER)!,
      status: MembershipStatus.ACTIVE,
      activatedAt: new Date(),
    },
  });
  await prisma.clinicMembership.create({
    data: {
      clinicId: clinicB.id,
      userId: staffB.id,
      roleId: roleIds.get(Role.CLINIC_MEMBER)!,
      status: MembershipStatus.ACTIVE,
      activatedAt: new Date(),
    },
  });
  await prisma.clinicMembership.create({
    data: {
      clinicId: clinicA.id,
      userId: doctorA.id,
      roleId: roleIds.get(Role.CLINIC_MEMBER)!,
      status: MembershipStatus.ACTIVE,
      activatedAt: new Date(),
    },
  });
});

afterAll(async () => {
  await prisma.passwordResetToken.deleteMany({
    where: { userId: { in: createdUserIds } },
  });
  await prisma.userSession.deleteMany({
    where: { userId: { in: createdUserIds } },
  });
  await prisma.clinicMembership.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  await prisma.securityEvent.deleteMany({
    where: {
      OR: [
        { actorUserId: { in: createdUserIds } },
        { clinicId: { in: createdClinicIds } },
      ],
    },
  });
  await prisma.loginAttempt.deleteMany({
    where: { emailNormalized: { in: createdEmails.map((e) => e.toLowerCase()) } },
  });
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await prisma.clinic.deleteMany({ where: { id: { in: createdClinicIds } } });

  await prisma.$disconnect();
});

describe("authentication against PostgreSQL", () => {
  it("logs in, creates a session and resolves the owner's clinic", async () => {
    const result = await login({ email: ownerA.email, password: TEST_PASSWORD });
    requireOk(result);

    expect(result.redirectTo).toBe(`/c/${clinicA.slug}`);

    const auth = await authFor(result.token);
    expect(auth.user.id).toBe(ownerA.id);

    const ctx = await resolveTenantContext(auth, clinicA.slug);
    expect(ctx.clinicId).toBe(clinicA.id);
    expect(ctx.role).toBe(Role.CLINIC_OWNER);
    expect(ctx.permissions).toContain(Permission.CLINIC_PROFILE_MANAGE);
    expect(ctx.permissions).toContain(Permission.CLINIC_STAFF_MANAGE);
    expect(ctx.permissions).toContain(Permission.MEDICAL_READ);
    expect(ctx.permissions).toContain(Permission.MEDICAL_WRITE);
    expect(ctx.permissions).toContain(Permission.CONSULTATION_CREATE);
    expect(ctx.permissions).toContain(Permission.AUDIT_READ);
  });

  it("rejects a logged-in member from clinic B when resolving clinic A", async () => {
    const result = await login({ email: staffB.email, password: TEST_PASSWORD });
    requireOk(result);

    const auth = await authFor(result.token);

    const clinicBCtx = await resolveTenantContext(auth, clinicB.slug);
    expect(clinicBCtx.role).toBe(Role.CLINIC_MEMBER);
    // Members carry the full clinical set but never clinic administration.
    expect(clinicBCtx.permissions).toContain(Permission.MEDICAL_READ);
    expect(clinicBCtx.permissions).toContain(Permission.MEDICAL_WRITE);
    expect(clinicBCtx.permissions).not.toContain(Permission.CLINIC_STAFF_MANAGE);
    expect(clinicBCtx.permissions).not.toContain(Permission.AUDIT_READ);

    await expect(resolveTenantContext(auth, clinicA.slug)).rejects.toBeInstanceOf(
      NotFoundError,
    );

    expect(() => ensureResourceClinic(clinicBCtx, clinicA.id)).toThrow(
      NotFoundError,
    );
  });

  it("enforces the role and permission matrix for a doctor context", async () => {
    const created = await createSession({
      userId: doctorA.id,
      clinicId: clinicA.id,
      ttlHours: 1,
    });
    const auth = await authFor(created.token);
    const ctx: TenantContext = await resolveTenantContext(auth, clinicA.slug);

    expect(ctx.role).toBe(Role.CLINIC_MEMBER);
    expect(() => requirePermission(ctx, Permission.MEDICAL_READ)).not.toThrow();
    expect(() =>
      requirePermission(ctx, Permission.CLINIC_STAFF_MANAGE),
    ).toThrow(ForbiddenError);
    expect(() => requireRoleFromContext(ctx, [Role.CLINIC_MEMBER])).not.toThrow();
    expect(() => requireRoleFromContext(ctx, [Role.CLINIC_OWNER])).toThrow(
      ForbiddenError,
    );
  });

  it("does not accept an expired server-side session", async () => {
    const created = await createSession({
      userId: doctorA.id,
      clinicId: clinicA.id,
      ttlHours: -1,
    });

    await expect(findValidSession(created.token)).resolves.toBeNull();
  });

  it("throttles repeated failed logins using the DB counter", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const failed = await login({
        email: staffB.email,
        password: "definitely-the-wrong-password",
      });
      expect(failed.ok).toBe(false);
    }

    const blocked = await login({
      email: staffB.email,
      password: "definitely-the-wrong-password",
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.code).toBe("rate_limited");
    }
  });

  it("stores password-reset tokens hashed, single-use and expiring", async () => {
    const resetToken = generateToken();
    const tokenHash = hashToken(resetToken);

    await prisma.passwordResetToken.create({
      data: {
        userId: ownerA.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });

    const stored = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });
    expect(stored).not.toBeNull();
    expect(stored?.tokenHash).toBe(tokenHash);
    expect(stored?.tokenHash).not.toBe(resetToken);

    const first = await confirmPasswordReset({
      token: resetToken,
      password: "New-Integration-Pass-456",
    });
    expect(first.ok).toBe(true);

    const second = await confirmPasswordReset({
      token: resetToken,
      password: "Another-Integration-Pass-789",
    });
    expect(second.ok).toBe(false);

    const reused = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });
    expect(reused?.usedAt).not.toBeNull();

    const expiredToken = generateToken();
    await prisma.passwordResetToken.create({
      data: {
        userId: ownerA.id,
        tokenHash: hashToken(expiredToken),
        expiresAt: new Date(Date.now() - 1_000),
      },
    });
    const expired = await confirmPasswordReset({
      token: expiredToken,
      password: "Expired-Integration-Pass-321",
    });
    expect(expired.ok).toBe(false);

    // Request flow creates a hashed token and never reveals whether the email exists.
    await requestPasswordReset({ email: "nobody-here@example.test" });
    const before = await prisma.passwordResetToken.count({
      where: { userId: ownerA.id },
    });
    await requestPasswordReset({ email: ownerA.email.toUpperCase() });
    const after = await prisma.passwordResetToken.count({
      where: { userId: ownerA.id },
    });
    expect(after).toBe(before + 1);
  });
});
