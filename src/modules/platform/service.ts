import prisma from "@/lib/database";
import { verifyPassword } from "@/lib/auth/password";
import { checkLoginRateLimit, recordLoginAttempt } from "@/lib/auth/rate-limit";
import { normalizeEmail } from "@/lib/auth/rate-limit-policy";
import { recordSecurityEvent } from "@/lib/auth/security-log";
import {
  createPlatformSession,
  revokePlatformSessionByToken,
} from "@/lib/auth/platform-session";
import { writeAuditLog } from "@/lib/security/audit";
import { NotFoundError } from "@/lib/auth/errors";

const BCRYPT_DUMMY_HASH =
  "$2b$12$QsBbioTPYyTGE/ol7.SHuOjdpvzXIb3VWkNVlJ919P7/cjpfmT6IW";

const GENERIC_MESSAGE = "Incorrect email or password.";
const RATE_LIMIT_MESSAGE =
  "Too many sign-in attempts. Please wait a few minutes and try again.";

export type PlatformLoginResult =
  | {
      ok: true;
      token: string;
      expiresAt: Date;
      redirectTo: string;
      platformUserId: string;
    }
  | {
      ok: false;
      code: "invalid_credentials" | "rate_limited" | "account_inactive";
      message: string;
    };

export async function loginPlatformAdmin(input: {
  email: string;
  password: string;
  ipHash?: string | null;
  userAgentHash?: string | null;
  now?: Date;
}): Promise<PlatformLoginResult> {
  const now = input.now ?? new Date();
  const email = normalizeEmail(input.email);

  const rate = await checkLoginRateLimit(email, input.ipHash, now);
  if (rate.limited) {
    await recordLoginAttempt({
      email,
      ipHash: input.ipHash,
      succeeded: false,
      now,
    });
    await recordSecurityEvent({
      eventType: "RATE_LIMITED",
      severity: "HIGH",
      description: "Platform sign-in blocked by rate limit",
      ipHash: input.ipHash,
      metadata: { reason: rate.reason, scope: "platform" },
    });
    return { ok: false, code: "rate_limited", message: RATE_LIMIT_MESSAGE };
  }

  const platformUser = await prisma.platformUser.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, deletedAt: null },
  });

  const passwordValid = await verifyPassword(
    input.password,
    platformUser?.passwordHash ?? BCRYPT_DUMMY_HASH,
  );

  if (!platformUser || !passwordValid) {
    await recordLoginAttempt({
      email,
      ipHash: input.ipHash,
      succeeded: false,
      now,
    });
    await recordSecurityEvent({
      eventType: "LOGIN_FAILED",
      severity: "MEDIUM",
      description: "Failed platform sign-in",
      platformUserId: platformUser?.id ?? null,
      ipHash: input.ipHash,
      metadata: { scope: "platform" },
    });
    return {
      ok: false,
      code: "invalid_credentials",
      message: GENERIC_MESSAGE,
    };
  }

  if (platformUser.status !== "ACTIVE") {
    await recordLoginAttempt({
      email,
      ipHash: input.ipHash,
      succeeded: false,
      now,
    });
    await recordSecurityEvent({
      eventType: "LOGIN_FAILED",
      severity: "MEDIUM",
      description: "Platform sign-in attempted by inactive administrator",
      platformUserId: platformUser.id,
      ipHash: input.ipHash,
      metadata: { scope: "platform" },
    });
    return {
      ok: false,
      code: "account_inactive",
      message: "This platform account is not active.",
    };
  }

  const session = await createPlatformSession({
    platformUserId: platformUser.id,
    ipHash: input.ipHash,
    userAgentHash: input.userAgentHash,
    now,
  });

  await prisma.platformUser.update({
    where: { id: platformUser.id },
    data: { lastLoginAt: now },
  });

  await Promise.all([
    recordLoginAttempt({ email, ipHash: input.ipHash, succeeded: true, now }),
    recordSecurityEvent({
      eventType: "LOGIN_SUCCESS",
      severity: "LOW",
      description: "Successful platform sign-in",
      platformUserId: platformUser.id,
      ipHash: input.ipHash,
      metadata: { scope: "platform" },
    }),
    writeAuditLog({
      actorPlatformUserId: platformUser.id,
      action: "platform.login",
      entityType: "platform_user",
      entityId: platformUser.id,
      summary: "Platform administrator signed in",
    }),
  ]);

  return {
    ok: true,
    token: session.token,
    expiresAt: session.expiresAt,
    redirectTo: "/platform/clinics",
    platformUserId: platformUser.id,
  };
}

export async function logoutPlatformAdmin(
  rawToken: string | null,
  now: Date = new Date(),
): Promise<void> {
  if (!rawToken) {
    return;
  }
  await revokePlatformSessionByToken(rawToken, "platform_logout", now);
}

export interface PlatformClinicRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  timezone: string;
  createdAt: Date;
  suspendedReason: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
  memberships: number;
  patients: number;
}

export async function listPlatformClinics(): Promise<PlatformClinicRow[]> {
  const clinics = await prisma.clinic.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      timezone: true,
      createdAt: true,
      suspendedReason: true,
      memberships: {
        where: { role: { key: "CLINIC_OWNER" }, deletedAt: null },
        take: 1,
        select: { user: { select: { fullName: true, email: true } } },
      },
      _count: { select: { memberships: true, patients: true } },
    },
  });

  return clinics.map((clinic) => ({
    id: clinic.id,
    name: clinic.name,
    slug: clinic.slug,
    status: clinic.status,
    timezone: clinic.timezone,
    createdAt: clinic.createdAt,
    suspendedReason: clinic.suspendedReason,
    ownerName: clinic.memberships[0]?.user.fullName ?? null,
    ownerEmail: clinic.memberships[0]?.user.email ?? null,
    memberships: clinic._count.memberships,
    patients: clinic._count.patients,
  }));
}

async function requireClinic(clinicId: string) {
  const clinic = await prisma.clinic.findFirst({
    where: { id: clinicId, deletedAt: null },
    select: { id: true, name: true, slug: true, status: true },
  });
  if (!clinic) {
    throw new NotFoundError("Clinic not found.");
  }
  return clinic;
}

export async function suspendClinic(input: {
  platformUserId: string;
  clinicId: string;
  reason: string;
}): Promise<void> {
  const clinic = await requireClinic(input.clinicId);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.clinic.update({
      where: { id: clinic.id },
      data: {
        status: "SUSPENDED",
        suspendedReason: input.reason || "Suspended by platform administrator",
      },
    });
    await tx.userSession.updateMany({
      where: { clinicId: clinic.id, revokedAt: null },
      data: { revokedAt: now, revokedReason: "clinic_suspended" },
    });
    await tx.auditLog.create({
      data: {
        clinicId: clinic.id,
        actorPlatformUserId: input.platformUserId,
        action: "platform.clinic.suspended",
        entityType: "clinic",
        entityId: clinic.id,
        summary: `Clinic ${clinic.name} suspended`,
        changes: { reason: input.reason || null },
      },
    });
  });
}

export async function reactivateClinic(input: {
  platformUserId: string;
  clinicId: string;
}): Promise<void> {
  const clinic = await requireClinic(input.clinicId);

  await prisma.$transaction(async (tx) => {
    await tx.clinic.update({
      where: { id: clinic.id },
      data: { status: "ACTIVE", suspendedReason: null },
    });
    await tx.auditLog.create({
      data: {
        clinicId: clinic.id,
        actorPlatformUserId: input.platformUserId,
        action: "platform.clinic.reactivated",
        entityType: "clinic",
        entityId: clinic.id,
        summary: `Clinic ${clinic.name} reactivated`,
      },
    });
  });
}
