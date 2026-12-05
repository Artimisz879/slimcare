import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  MembershipStatus,
  Permission,
  Role,
} from "@/generated/prisma/enums";
import prisma from "@/lib/database";
import { hashPassword } from "@/lib/auth/password";
import { generateToken, hashToken, tokenPrefix } from "@/lib/auth/token";
import {
  createSession,
  findValidSession,
} from "@/lib/auth/session";
import {
  resolveTenantContext,
  type TenantContext,
} from "@/lib/auth/guards";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";
import {
  createRegistrationToken,
  createStaff,
  createClinic,
  getClinicProfile,
  listRegistrationTokens,
  listStaff,
  revokeRegistrationToken,
  setStaffStatus,
  updateClinicProfile,
  validateRegistrationToken,
} from "@/modules/clinics/service";
import { login } from "@/modules/authentication/service";
import {
  listPlatformClinics,
  loginPlatformAdmin,
  reactivateClinic,
  suspendClinic,
} from "@/modules/platform/service";
import { findValidPlatformSession } from "@/lib/auth/platform-session";

/**
 * Real PostgreSQL integration coverage for Phase 2. Two synthetic clinics are
 * created through the real onboarding service; every assertion checks the
 * database or a service result, never a mock.
 */

const PLATFORM_PASSWORD = "Platform-Integration-123";
const OWNER_PASSWORD = "Owner-Integration-123";
const NURSE_PASSWORD = "Nurse-Integration-123";
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const createdClinicIds: string[] = [];
const createdUserIds: string[] = [];
const createdEmails: string[] = [];
let platformUserId = "";
const platformEmail = `platform-${suffix}@example.test`;

let clinicA: { id: string; slug: string; name: string };
let clinicB: { id: string; slug: string; name: string };
let ownerA: { id: string; email: string };
let ownerB: { id: string; email: string };
let rawTokenA = "";
let ownerACtx: TenantContext;

function requireOk<T extends { ok: boolean }>(
  result: T,
): asserts result is T & { ok: true } {
  if (!result.ok) {
    throw new Error(`Expected success, received ${JSON.stringify(result)}`);
  }
}

function tokenFromUrl(url: string): string {
  const parts = new URL(url).pathname.split("/");
  return parts[parts.length - 1]!;
}

async function ctxFor(
  userId: string,
  clinicId: string,
  slug: string,
): Promise<{ ctx: TenantContext; token: string }> {
  const session = await createSession({ userId, clinicId, ttlHours: 1 });
  const auth = await findValidSession(session.token);
  if (!auth) {
    throw new Error("Expected a valid session");
  }
  return { ctx: await resolveTenantContext(auth, slug), token: session.token };
}

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;

  for (const [key, name] of [
    [Role.SUPER_ADMIN, "Platform administrator"],
    [Role.CLINIC_OWNER, "Clinic owner"],
    [Role.CLINIC_MEMBER, "Clinic member"],
  ] as const) {
    await prisma.roleDefinition.upsert({
      where: { key },
      update: {},
      create: { key, name, isSystem: true },
    });
  }

  const platformUser = await prisma.platformUser.create({
    data: {
      email: platformEmail,
      fullName: "Platform Administrator",
      passwordHash: await hashPassword(PLATFORM_PASSWORD, 4),
      status: "ACTIVE",
    },
  });
  platformUserId = platformUser.id;

  const clinicAResult = await createClinic(
    {
      name: `Phase 2 Clinic A ${suffix}`,
      slug: `phase2-a-${suffix}`,
      timezone: "Asia/Kuala_Lumpur",
      ownerFullName: "Owner A",
      ownerEmail: `owner-a-${suffix}@example.test`,
      ownerPassword: OWNER_PASSWORD,
    },
    { platformUserId },
  );
  requireOk(clinicAResult);

  const clinicBResult = await createClinic(
    {
      name: `Phase 2 Clinic B ${suffix}`,
      slug: `phase2-b-${suffix}`,
      timezone: "Asia/Kuala_Lumpur",
      ownerFullName: "Owner B",
      ownerEmail: `owner-b-${suffix}@example.test`,
      ownerPassword: OWNER_PASSWORD,
    },
    { platformUserId },
  );
  requireOk(clinicBResult);

  clinicA = {
    id: clinicAResult.clinic.id,
    slug: clinicAResult.clinic.slug,
    name: clinicAResult.clinic.name,
  };
  clinicB = {
    id: clinicBResult.clinic.id,
    slug: clinicBResult.clinic.slug,
    name: clinicBResult.clinic.name,
  };
  ownerA = {
    id: clinicAResult.owner.id,
    email: clinicAResult.owner.email,
  };
  ownerB = {
    id: clinicBResult.owner.id,
    email: clinicBResult.owner.email,
  };
  rawTokenA = tokenFromUrl(clinicAResult.registrationLink.registrationUrl);

  createdClinicIds.push(clinicA.id, clinicB.id);
  createdUserIds.push(ownerA.id, ownerB.id);
  createdEmails.push(ownerA.email, ownerB.email);

  const ownerASession = await ctxFor(ownerA.id, clinicA.id, clinicA.slug);
  ownerACtx = ownerASession.ctx;
});

afterAll(async () => {
  await prisma.platformSession.deleteMany({
    where: { platformUserId },
  });
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { clinicId: { in: createdClinicIds } },
        { actorPlatformUserId: platformUserId },
      ],
    },
  });
  await prisma.securityEvent.deleteMany({
    where: {
      OR: [
        { clinicId: { in: createdClinicIds } },
        { actorUserId: { in: createdUserIds } },
        { actorPlatformUserId: platformUserId },
      ],
    },
  });
  await prisma.loginAttempt.deleteMany({
    where: {
      emailNormalized: { in: [...createdEmails, platformEmail].map((e) => e.toLowerCase()) },
    },
  });
  await prisma.userSession.deleteMany({
    where: { userId: { in: createdUserIds } },
  });
  await prisma.formAnswer.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  await prisma.formSubmission.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  await prisma.patientConsent.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  await prisma.patient.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  // Published form history is trigger-protected; teardown only.
  await prisma.$transaction(async (tx) => {
    await tx.$queryRawUnsafe(
      "SELECT set_config('slimcare.form_history_maintenance', 'on', true)",
    );
    await tx.intakeFormField.deleteMany({
      where: { clinicId: { in: createdClinicIds } },
    });
    await tx.intakeFormVersion.deleteMany({
      where: { clinicId: { in: createdClinicIds } },
    });
    await tx.intakeForm.deleteMany({
      where: { clinicId: { in: createdClinicIds } },
    });
  });
  await prisma.registrationToken.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  await prisma.clinicSetting.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  await prisma.clinicMembership.deleteMany({
    where: { clinicId: { in: createdClinicIds } },
  });
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await prisma.clinic.deleteMany({ where: { id: { in: createdClinicIds } } });
  await prisma.platformUser.deleteMany({ where: { id: platformUserId } });

  await prisma.$disconnect();
});

describe("clinic onboarding and settings", () => {
  it("creates the clinic, owner membership, settings row and hashed registration token", async () => {
    const clinic = await prisma.clinic.findUnique({
      where: { id: clinicA.id },
      include: {
        clinicSettings: true,
        memberships: {
          where: { userId: ownerA.id },
          include: { role: true },
        },
      },
    });

    expect(clinic).not.toBeNull();
    expect(clinic?.status).toBe("ACTIVE");
    expect(clinic?.clinicSettings.length).toBeGreaterThanOrEqual(1);
    expect(clinic?.clinicSettings.some((row) => row.key === "branding")).toBe(true);
    expect(clinic?.memberships[0]?.role.key).toBe(Role.CLINIC_OWNER);
    expect(clinic?.memberships[0]?.status).toBe(MembershipStatus.ACTIVE);

    const storedToken = await prisma.registrationToken.findFirst({
      where: { clinicId: clinicA.id },
    });
    expect(storedToken).not.toBeNull();
    expect(storedToken?.tokenHash).toBe(hashToken(rawTokenA));
    expect(storedToken?.tokenHash).not.toBe(rawTokenA);

    const duplicate = await createClinic(
      {
        name: "Duplicate clinic",
        slug: clinicA.slug,
        timezone: "Asia/Kuala_Lumpur",
        ownerFullName: "Someone Else",
        ownerEmail: `duplicate-${suffix}@example.test`,
        ownerPassword: OWNER_PASSWORD,
      },
      { platformUserId },
    );
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.code).toBe("slug_taken");
    }
  });

  it("updates the clinic profile and branding, and rejects another clinic's id", async () => {
    const updated = await updateClinicProfile(ownerACtx, clinicA.id, {
      name: `Phase 2 Clinic A Updated ${suffix}`,
      legalName: "SlimCare Test Sdn Bhd",
      registrationNo: "202601234567",
      email: "clinic-a@example.test",
      phone: "+60 3-1234 5678",
      website: "https://clinic-a.example.test",
      addressLine1: "1 Jalan Test",
      addressLine2: "",
      city: "Kuala Lumpur",
      state: "Wilayah Persekutuan",
      postcode: "50000",
      timezone: "Asia/Kuala_Lumpur",
      brandColor: "#14b8a6",
    });

    expect(updated.name).toContain("Updated");
    expect(updated.brandColor).toBe("#14b8a6");
    expect(updated.email).toBe("clinic-a@example.test");
    clinicA.name = updated.name;

    await expect(
      updateClinicProfile(ownerACtx, clinicB.id, {
        name: "Hijacked",
        legalName: "",
        registrationNo: "",
        email: "",
        phone: "",
        website: "",
        addressLine1: "",
        addressLine2: "",
        city: "",
        state: "",
        postcode: "",
        timezone: "Asia/Kuala_Lumpur",
        brandColor: "#0d9488",
      }),
    ).rejects.toBeInstanceOf(NotFoundError);

    await expect(
      getClinicProfile(ownerACtx, clinicB.id),
    ).rejects.toBeInstanceOf(NotFoundError);

    const securityEvent = await prisma.securityEvent.findFirst({
      where: {
        actorUserId: ownerA.id,
        clinicId: clinicA.id,
        eventType: "PERMISSION_DENIED",
      },
      orderBy: { createdAt: "desc" },
    });
    expect(securityEvent).not.toBeNull();
    const metadata = securityEvent?.metadata as
      | { attemptedClinicId?: string }
      | null
      | undefined;
    expect(metadata?.attemptedClinicId).toBe(clinicB.id);

    const audit = await prisma.auditLog.findFirst({
      where: {
        actorUserId: ownerA.id,
        clinicId: clinicA.id,
        action: "security.cross_clinic_access_denied",
      },
    });
    expect(audit).not.toBeNull();
  });
});

describe("registration tokens and QR validation", () => {
  it("validates the real token hash and returns the clinic only for a valid token", async () => {
    const validation = await validateRegistrationToken(rawTokenA);
    expect(validation.ok).toBe(true);
    if (validation.ok) {
      expect(validation.clinic.id).toBe(clinicA.id);
    }

    const invalid = await validateRegistrationToken("not-a-real-token-value");
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.reason).toBe("invalid");
    }
  });

  it("rejects expired, revoked and exhausted tokens", async () => {
    const expiredRaw = generateToken();
    await prisma.registrationToken.create({
      data: {
        clinicId: clinicA.id,
        createdById: ownerA.id,
        tokenHash: hashToken(expiredRaw),
        tokenPrefix: tokenPrefix(expiredRaw),
        expiresAt: new Date(Date.now() - 1_000),
        maxUses: 10,
      },
    });
    const expired = await validateRegistrationToken(expiredRaw);
    expect(expired.ok).toBe(false);
    if (!expired.ok) {
      expect(expired.reason).toBe("expired");
    }

    const link = await createRegistrationToken(ownerACtx, {
      label: "Integration QR",
      expiresInDays: 30,
      maxUses: 10,
    });
    expect(link.registrationUrl).toContain("/register/");
    expect(link.qrDataUrl.startsWith("data:image/png;base64,")).toBe(true);

    const freshRaw = tokenFromUrl(link.registrationUrl);
    const beforeRevoke = await validateRegistrationToken(freshRaw);
    expect(beforeRevoke.ok).toBe(true);

    await revokeRegistrationToken(ownerACtx, link.tokenId);
    const afterRevoke = await validateRegistrationToken(freshRaw);
    expect(afterRevoke.ok).toBe(false);
    if (!afterRevoke.ok) {
      expect(afterRevoke.reason).toBe("revoked");
    }

    const state = await listRegistrationTokens(ownerACtx);
    expect(state.canManage).toBe(true);
    expect(state.tokens.some((token) => token.id === link.tokenId)).toBe(true);
  });
});

describe("staff management and single-role restrictions", () => {
  it("lets the owner add a member; the member cannot manage staff", async () => {
    const created = await createStaff(ownerACtx, {
      fullName: "Nurse Integration",
      email: `nurse-${suffix}@example.test`,
      password: NURSE_PASSWORD,
      jobTitle: "Nurse",
    });
    requireOk(created);

    createdUserIds.push(created.staff.userId);
    createdEmails.push(created.staff.email);
    expect(created.staff.role).toBe(Role.CLINIC_MEMBER);

    const nurseSession = await ctxFor(
      created.staff.userId,
      clinicA.id,
      clinicA.slug,
    );
    expect(nurseSession.ctx.role).toBe(Role.CLINIC_MEMBER);
    expect(nurseSession.ctx.permissions).toContain(Permission.MEDICAL_WRITE);
    expect(nurseSession.ctx.permissions).toContain(
      Permission.CONSULTATION_CREATE,
    );
    expect(nurseSession.ctx.permissions).not.toContain(Permission.AUDIT_READ);

    await expect(listStaff(nurseSession.ctx)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(
      createStaff(nurseSession.ctx, {
        fullName: "Unapproved Doctor",
        email: `unapproved-${suffix}@example.test`,
        password: NURSE_PASSWORD,
        jobTitle: "Doctor",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const staff = await listStaff(ownerACtx);
    expect(staff.some((member) => member.email === created.staff.email)).toBe(true);
    expect(staff.some((member) => member.isOwner)).toBe(true);

    // The owner cannot create another owner: createStaff always makes a member.
    const duplicate = await createStaff(ownerACtx, {
      fullName: "Duplicate",
      email: created.staff.email,
      password: NURSE_PASSWORD,
      jobTitle: "Doctor",
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.code).toBe("email_in_use");
      expect(duplicate.message).toContain("different email");
    }

    const ownerMembership = staff.find((member) => member.isOwner);
    expect(ownerMembership).toBeDefined();
    await expect(
      setStaffStatus(ownerACtx, {
        membershipId: ownerMembership!.membershipId,
        status: "SUSPENDED",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const suspended = await setStaffStatus(ownerACtx, {
      membershipId: created.staff.membershipId,
      status: "SUSPENDED",
    });
    expect(suspended.status).toBe(MembershipStatus.SUSPENDED);

    // The member's clinic-scoped session is revoked immediately...
    await expect(findValidSession(nurseSession.token)).resolves.toBeNull();
    // ...the account is deactivated, but no rows are removed.
    const suspendedUser = await prisma.user.findUniqueOrThrow({
      where: { id: created.staff.userId },
      select: { status: true },
    });
    expect(suspendedUser.status).toBe("SUSPENDED");
    const archived = await listStaff(ownerACtx);
    expect(
      archived.some(
        (member) =>
          member.membershipId === created.staff.membershipId &&
          member.status === MembershipStatus.SUSPENDED,
      ),
    ).toBe(true);

    const loginAttempt = await login({
      email: created.staff.email,
      password: NURSE_PASSWORD,
    });
    expect(loginAttempt.ok).toBe(false);
    if (!loginAttempt.ok) {
      expect(loginAttempt.code).toBe("membership_suspended");
      expect(loginAttempt.message).toContain("suspended by the owner");
    }

    const restored = await setStaffStatus(ownerACtx, {
      membershipId: created.staff.membershipId,
      status: "ACTIVE",
    });
    expect(restored.status).toBe(MembershipStatus.ACTIVE);

    const afterRestore = await login({
      email: created.staff.email,
      password: NURSE_PASSWORD,
    });
    expect(afterRestore.ok).toBe(true);
  });

  it("keeps everything tenant-scoped: one member cannot act on another clinic", async () => {
    const staffA = await listStaff(ownerACtx);
    const target = staffA.find((member) => !member.isOwner);
    expect(target).toBeDefined();

    const ownerBSession = await ctxFor(ownerB.id, clinicB.id, clinicB.slug);
    await expect(
      setStaffStatus(ownerBSession.ctx, {
        membershipId: target!.membershipId,
        status: "SUSPENDED",
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("platform administration", () => {
  it("signs a platform user in and lists clinics with real metadata", async () => {
    const result = await loginPlatformAdmin({
      email: platformEmail,
      password: PLATFORM_PASSWORD,
    });
    requireOk(result);

    const session = await findValidPlatformSession(result.token);
    expect(session?.platformUser.id).toBe(platformUserId);

    const clinics = await listPlatformClinics();
    const rowA = clinics.find((clinic) => clinic.id === clinicA.id);
    const rowB = clinics.find((clinic) => clinic.id === clinicB.id);
    expect(rowA).toBeDefined();
    expect(rowB).toBeDefined();
    expect(rowA?.ownerEmail).toBe(ownerA.email);
    expect(rowB?.ownerEmail).toBe(ownerB.email);
  });

  it("suspends and reactivates a clinic, blocking and restoring tenant access", async () => {
    const ownerBSession = await ctxFor(ownerB.id, clinicB.id, clinicB.slug);
    expect(ownerBSession.ctx.clinicId).toBe(clinicB.id);

    await suspendClinic({
      platformUserId,
      clinicId: clinicB.id,
      reason: "Integration suspension test",
    });

    const suspendedClinic = await prisma.clinic.findUnique({
      where: { id: clinicB.id },
      select: { status: true, suspendedReason: true },
    });
    expect(suspendedClinic?.status).toBe("SUSPENDED");
    expect(suspendedClinic?.suspendedReason).toBe("Integration suspension test");

    // Suspension revokes the clinic-scoped session.
    await expect(findValidSession(ownerBSession.token)).resolves.toBeNull();

    const auth = await findValidSession(
      (await createSession({ userId: ownerB.id, clinicId: clinicB.id })).token,
    );
    expect(auth).not.toBeNull();
    await expect(
      resolveTenantContext(auth!, clinicB.slug),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await reactivateClinic({ platformUserId, clinicId: clinicB.id });

    const reactivatedAuth = await findValidSession(
      (await createSession({ userId: ownerB.id, clinicId: clinicB.id })).token,
    );
    expect(reactivatedAuth).not.toBeNull();
    const restoredCtx = await resolveTenantContext(reactivatedAuth!, clinicB.slug);
    expect(restoredCtx.clinicId).toBe(clinicB.id);

    const platformAudit = await prisma.auditLog.findFirst({
      where: {
        actorPlatformUserId: platformUserId,
        action: "platform.clinic.suspended",
        clinicId: clinicB.id,
      },
    });
    expect(platformAudit).not.toBeNull();
  });
});
