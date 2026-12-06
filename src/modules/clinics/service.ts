import { randomInt } from "node:crypto";
import QRCode from "qrcode";
import prisma from "@/lib/database";
import { Permission, Role, TokenPurpose } from "@/generated/prisma/enums";
import { checkPasswordPolicy, hashPassword } from "@/lib/auth/password";
import {
  hasPermission,
  requirePermission,
  type TenantContext,
} from "@/lib/auth/guards";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";
import { generateToken, hashToken, tokenPrefix } from "@/lib/auth/token";
import { recordTenantViolation } from "@/lib/security/tenant";
import { seedDefaultIntakeForm } from "@/modules/intake/default-form";
import {
  type ClinicProfileInput,
  type CreateClinicInput,
  type CreateStaffInput,
  type GenerateRegistrationTokenInput,
  type UpdateStaffStatusInput,
} from "./schemas";

/**
 * Clinic administration use cases.
 *
 * Every tenant-bound service takes the resolved TenantContext and scopes every
 * query by `ctx.clinicId`. Identifiers supplied by a form are treated as
 * untrusted: a resource belonging to another clinic produces a 404 plus a
 * security event and audit row (ARCHITECTURE §3.2, Scenario D).
 */

const REGISTRATION_TOKEN_TTL_DAYS = 90;

function appBaseUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

function blankToNull(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function displayDate(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  }).format(date);
}

async function denyCrossClinic(
  ctx: TenantContext,
  attemptedClinicId: string,
  resourceType: string,
  resourceId?: string,
): Promise<never> {
  await recordTenantViolation({
    actorUserId: ctx.userId,
    actorClinicId: ctx.clinicId,
    attemptedClinicId,
    resourceType,
    resourceId: resourceId ?? null,
    requestId: ctx.requestId,
  });
  throw new NotFoundError("Not found.");
}

async function assertClinicScope(
  ctx: TenantContext,
  clinicId: string,
  resourceType: string,
  resourceId?: string,
): Promise<void> {
  if (clinicId !== ctx.clinicId) {
    await denyCrossClinic(ctx, clinicId, resourceType, resourceId);
  }
}

export interface RegistrationLink {
  tokenId: string;
  registrationUrl: string;
  qrDataUrl: string;
  expiresAt: Date;
  expiresAtLabel: string;
}

export async function buildRegistrationLink(input: {
  tokenId: string;
  token: string;
  expiresAt: Date;
  timezone: string;
}): Promise<RegistrationLink> {
  const registrationUrl = `${appBaseUrl()}/register/${input.token}`;
  const qrDataUrl = await QRCode.toDataURL(registrationUrl, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#0f172a", light: "#ffffff" },
  });

  return {
    tokenId: input.tokenId,
    registrationUrl,
    qrDataUrl,
    expiresAt: input.expiresAt,
    expiresAtLabel: displayDate(input.expiresAt, input.timezone),
  };
}

// ---------------------------------------------------------------------------
// Clinic creation (super admin onboarding)
// ---------------------------------------------------------------------------

export interface CreatedClinicOwner {
  id: string;
  email: string;
  fullName: string;
}

export type CreateClinicResult =
  | {
      ok: true;
      clinic: { id: string; name: string; slug: string; timezone: string };
      owner: CreatedClinicOwner;
      registrationLink: RegistrationLink;
    }
  | {
      ok: false;
      code: "slug_taken" | "email_taken" | "weak_password";
      message: string;
    };

export async function createClinic(
  input: CreateClinicInput,
  actor: { platformUserId: string },
): Promise<CreateClinicResult> {
  const passwordPolicy = checkPasswordPolicy(input.ownerPassword);
  if (!passwordPolicy.ok) {
    return {
      ok: false,
      code: "weak_password",
      message: passwordPolicy.reason ?? "Password does not meet the requirements.",
    };
  }

  const [existingSlug, existingUser] = await Promise.all([
    prisma.clinic.findUnique({
      where: { slug: input.slug },
      select: { id: true },
    }),
    prisma.user.findFirst({
      where: { email: { equals: input.ownerEmail, mode: "insensitive" } },
      select: { id: true },
    }),
  ]);

  if (existingSlug) {
    return {
      ok: false,
      code: "slug_taken",
      message: "That clinic URL is already in use.",
    };
  }
  if (existingUser) {
    return {
      ok: false,
      code: "email_taken",
      message: "An account with that owner email already exists.",
    };
  }

  const now = new Date();
  const passwordHash = await hashPassword(input.ownerPassword);
  const rawToken = generateToken();
  const tokenHash = hashToken(rawToken);
  const tokenExpiresAt = new Date(
    now.getTime() + REGISTRATION_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  );

  const created = await prisma.$transaction(async (tx) => {
    const role = await tx.roleDefinition.upsert({
      where: { key: Role.CLINIC_OWNER },
      update: {},
      create: {
        key: Role.CLINIC_OWNER,
        name: "Clinic owner",
        description: "Owns the clinic workspace, staff and billing.",
        isSystem: true,
      },
    });

    const clinic = await tx.clinic.create({
      data: {
        name: input.name,
        slug: input.slug,
        timezone: input.timezone,
        country: "MY",
        currency: "MYR",
        // Manual onboarding in the billing sandbox: the platform admin creates
        // the workspace deliberately; subscription activation arrives in Phase 7.
        status: "ACTIVE",
        createdByPlatformUserId: actor.platformUserId,
      },
      select: { id: true, name: true, slug: true, timezone: true },
    });

    await tx.clinicSetting.createMany({
      data: [
        {
          clinicId: clinic.id,
          key: "branding",
          value: { brandColor: "#0d9488" },
        },
        {
          clinicId: clinic.id,
          key: "registration",
          value: { defaultExpiryDays: REGISTRATION_TOKEN_TTL_DAYS },
        },
      ],
    });

    const owner = await tx.user.create({
      data: {
        email: input.ownerEmail,
        fullName: input.ownerFullName,
        passwordHash,
        status: "ACTIVE",
        emailVerifiedAt: now,
      },
      select: { id: true, email: true, fullName: true },
    });

    await tx.clinicMembership.create({
      data: {
        clinicId: clinic.id,
        userId: owner.id,
        roleId: role.id,
        status: "ACTIVE",
        activatedAt: now,
      },
    });

    const seededForm = await seedDefaultIntakeForm(tx, {
      clinicId: clinic.id,
      userId: owner.id,
      now,
    });
    if (seededForm.created) {
      await tx.auditLog.create({
        data: {
          clinicId: clinic.id,
          actorPlatformUserId: actor.platformUserId,
          action: "clinic.intake_form.seeded",
          entityType: "intake_form",
          entityId: seededForm.formId,
          summary: "Default patient intake form seeded and published",
          changes: { formVersionId: seededForm.versionId, versionNo: 1 },
        },
      });
    }

    const registrationToken = await tx.registrationToken.create({
      data: {
        clinicId: clinic.id,
        createdById: owner.id,
        tokenHash,
        tokenPrefix: tokenPrefix(rawToken),
        purpose: TokenPurpose.PATIENT_REGISTRATION,
        label: "Clinic registration QR",
        expiresAt: tokenExpiresAt,
        maxUses: 100_000,
      },
      select: { id: true },
    });

    await tx.auditLog.create({
      data: {
        clinicId: clinic.id,
        actorPlatformUserId: actor.platformUserId,
        action: "clinic.created",
        entityType: "clinic",
        entityId: clinic.id,
        summary: `Clinic ${clinic.name} created with owner ${owner.email}`,
        changes: { slug: clinic.slug, timezone: clinic.timezone },
      },
    });

    return { clinic, owner, registrationTokenId: registrationToken.id };
  });

  const registrationLink = await buildRegistrationLink({
    tokenId: created.registrationTokenId,
    token: rawToken,
    expiresAt: tokenExpiresAt,
    timezone: created.clinic.timezone,
  });

  return {
    ok: true,
    clinic: created.clinic,
    owner: created.owner,
    registrationLink,
  };
}

// ---------------------------------------------------------------------------
// Clinic profile and branding
// ---------------------------------------------------------------------------

export interface ClinicProfile {
  id: string;
  name: string;
  slug: string;
  legalName: string | null;
  registrationNo: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
  country: string;
  timezone: string;
  brandColor: string;
  status: string;
}

export async function getClinicProfile(
  ctx: TenantContext,
  clinicId: string,
): Promise<ClinicProfile> {
  requirePermission(ctx, Permission.CLINIC_READ);
  await assertClinicScope(ctx, clinicId, "clinic", clinicId);

  const clinic = await prisma.clinic.findFirst({
    where: { id: clinicId, deletedAt: null },
    include: { clinicSettings: { where: { key: "branding" } } },
  });

  if (!clinic) {
    throw new NotFoundError("Clinic not found.");
  }

  const branding = clinic.clinicSettings[0]?.value as
    | { brandColor?: unknown }
    | undefined;

  return {
    id: clinic.id,
    name: clinic.name,
    slug: clinic.slug,
    legalName: clinic.legalName,
    registrationNo: clinic.registrationNo,
    email: clinic.email,
    phone: clinic.phone,
    website: clinic.website,
    addressLine1: clinic.addressLine1,
    addressLine2: clinic.addressLine2,
    city: clinic.city,
    state: clinic.state,
    postcode: clinic.postcode,
    country: clinic.country,
    timezone: clinic.timezone,
    brandColor:
      typeof branding?.brandColor === "string"
        ? branding.brandColor
        : "#0d9488",
    status: clinic.status,
  };
}

export async function updateClinicProfile(
  ctx: TenantContext,
  clinicId: string,
  input: ClinicProfileInput,
): Promise<ClinicProfile> {
  requirePermission(ctx, Permission.CLINIC_PROFILE_MANAGE);
  await assertClinicScope(ctx, clinicId, "clinic", clinicId);

  const updated = await prisma.$transaction(async (tx) => {
    const clinic = await tx.clinic.update({
      where: { id: clinicId },
      data: {
        name: input.name,
        legalName: blankToNull(input.legalName),
        registrationNo: blankToNull(input.registrationNo),
        email: blankToNull(input.email),
        phone: blankToNull(input.phone),
        website: blankToNull(input.website),
        addressLine1: blankToNull(input.addressLine1),
        addressLine2: blankToNull(input.addressLine2),
        city: blankToNull(input.city),
        state: blankToNull(input.state),
        postcode: blankToNull(input.postcode),
        timezone: input.timezone,
      },
    });

    await tx.clinicSetting.upsert({
      where: { clinicId_key: { clinicId, key: "branding" } },
      update: { value: { brandColor: input.brandColor }, updatedById: ctx.userId },
      create: {
        clinicId,
        key: "branding",
        value: { brandColor: input.brandColor },
        updatedById: ctx.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        clinicId,
        actorUserId: ctx.userId,
        action: "clinic.profile.updated",
        entityType: "clinic",
        entityId: clinicId,
        summary: "Clinic profile and branding updated",
        changes: {
          name: clinic.name,
          timezone: clinic.timezone,
          brandColor: input.brandColor,
        },
        requestId: ctx.requestId,
      },
    });

    return clinic;
  });

  return getClinicProfile(ctx, updated.id);
}

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------

export interface StaffMember {
  membershipId: string;
  userId: string;
  fullName: string;
  email: string;
  role: string;
  jobTitle: string | null;
  status: string;
  activatedAt: Date | null;
  createdAt: Date;
  isOwner: boolean;
}

export async function listStaff(ctx: TenantContext): Promise<StaffMember[]> {
  requirePermission(ctx, Permission.CLINIC_STAFF_READ);
  if (ctx.role !== Role.CLINIC_OWNER) {
    throw new ForbiddenError("Only the clinic owner can view staff.");
  }

  const memberships = await prisma.clinicMembership.findMany({
    where: {
      clinicId: ctx.clinicId,
      deletedAt: null,
      status: { in: ["ACTIVE", "SUSPENDED"] },
    },
    include: {
      user: { select: { id: true, fullName: true, email: true, status: true } },
      role: { select: { key: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  return memberships.map((membership) => ({
    membershipId: membership.id,
    userId: membership.userId,
    fullName: membership.user.fullName,
    email: membership.user.email,
    role: membership.role.key,
    jobTitle: membership.jobTitle,
    status: membership.status,
    activatedAt: membership.activatedAt,
    createdAt: membership.createdAt,
    isOwner: membership.role.key === Role.CLINIC_OWNER,
  }));
}

export type CreateStaffResult =
  | { ok: true; staff: StaffMember }
  | {
      ok: false;
      code: "email_in_use" | "weak_password";
      message: string;
    };

export async function createStaff(
  ctx: TenantContext,
  input: CreateStaffInput,
): Promise<CreateStaffResult> {
  requirePermission(ctx, Permission.CLINIC_STAFF_MANAGE);
  if (ctx.role !== Role.CLINIC_OWNER) {
    throw new ForbiddenError("Only the clinic owner can add staff.");
  }

  const policy = checkPasswordPolicy(input.password);
  if (!policy.ok) {
    return {
      ok: false,
      code: "weak_password",
      message: policy.reason ?? "Password does not meet the requirements.",
    };
  }

  const existing = await prisma.user.findFirst({
    where: { email: { equals: input.email, mode: "insensitive" } },
    select: { id: true },
  });
  if (existing) {
    return {
      ok: false,
      code: "email_in_use",
      message:
        "That email is already registered to an account. Use a different email address for this staff member.",
    };
  }

  const now = new Date();
  const passwordHash = await hashPassword(input.password);
  const jobTitle = input.jobTitle.trim();

  const membership = await prisma.$transaction(async (tx) => {
    // One user belongs to one tenant, so every new staff account is a plain
    // CLINIC_MEMBER. The job title is a label only and confers no permission.
    const role = await tx.roleDefinition.upsert({
      where: { key: Role.CLINIC_MEMBER },
      update: {},
      create: {
        key: Role.CLINIC_MEMBER,
        name: "Clinic member",
        isSystem: true,
      },
    });

    const user = await tx.user.create({
      data: {
        email: input.email,
        fullName: input.fullName,
        passwordHash,
        status: "ACTIVE",
        emailVerifiedAt: now,
      },
    });

    const createdMembership = await tx.clinicMembership.create({
      data: {
        clinicId: ctx.clinicId,
        userId: user.id,
        roleId: role.id,
        status: "ACTIVE",
        jobTitle,
        invitedById: ctx.userId,
        activatedAt: now,
      },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        role: { select: { key: true } },
      },
    });

    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "clinic.staff.created",
        entityType: "clinic_membership",
        entityId: createdMembership.id,
        summary: `Staff account created for ${user.email} (${jobTitle})`,
        changes: { jobTitle, role: Role.CLINIC_MEMBER },
        requestId: ctx.requestId,
      },
    });

    return createdMembership;
  });

  return {
    ok: true,
    staff: {
      membershipId: membership.id,
      userId: membership.userId,
      fullName: membership.user.fullName,
      email: membership.user.email,
      role: membership.role.key,
      jobTitle: membership.jobTitle,
      status: membership.status,
      activatedAt: membership.activatedAt,
      createdAt: membership.createdAt,
      isOwner: false,
    },
  };
}

export async function setStaffStatus(
  ctx: TenantContext,
  input: UpdateStaffStatusInput,
): Promise<StaffMember> {
  requirePermission(ctx, Permission.CLINIC_STAFF_MANAGE);
  if (ctx.role !== Role.CLINIC_OWNER) {
    throw new ForbiddenError("Only the clinic owner can change staff access.");
  }

  const membership = await prisma.clinicMembership.findUnique({
    where: { id: input.membershipId },
    include: {
      user: { select: { id: true, fullName: true, email: true } },
      role: { select: { key: true } },
    },
  });

  if (!membership) {
    throw new NotFoundError("Staff record not found.");
  }
  if (membership.clinicId !== ctx.clinicId) {
    await denyCrossClinic(
      ctx,
      membership.clinicId,
      "clinic_membership",
      membership.id,
    );
  }
  if (membership.role.key === Role.CLINIC_OWNER) {
    throw new ForbiddenError("The clinic owner's access cannot be changed here.");
  }
  if (membership.role.key === Role.SUPER_ADMIN) {
    throw new ForbiddenError("Platform administrator access cannot be changed here.");
  }
  if (membership.userId === ctx.userId) {
    throw new ForbiddenError("You cannot change your own access.");
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.clinicMembership.update({
      where: { id: membership.id },
      data:
        input.status === "ACTIVE"
          ? { status: "ACTIVE", activatedAt: now, suspendedAt: null }
          : { status: "SUSPENDED", suspendedAt: now },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        role: { select: { key: true } },
      },
    });

    // One user = one tenant. Suspending deactivates the account and restores it
    // on reactivation; all rows (patients, audits, etc.) are left untouched.
    await tx.user.update({
      where: { id: membership.userId },
      data: { status: input.status === "ACTIVE" ? "ACTIVE" : "SUSPENDED" },
    });

    if (input.status === "SUSPENDED") {
      // Only sessions scoped to this clinic are revoked.
      await tx.userSession.updateMany({
        where: {
          userId: membership.userId,
          clinicId: ctx.clinicId,
          revokedAt: null,
        },
        data: { revokedAt: now, revokedReason: "membership_suspended" },
      });
    }

    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action:
          input.status === "ACTIVE"
            ? "clinic.staff.reactivated"
            : "clinic.staff.suspended",
        entityType: "clinic_membership",
        entityId: membership.id,
        summary: `Staff access ${input.status.toLowerCase()} for ${membership.user.email}`,
        changes: { jobTitle: membership.jobTitle, status: input.status },
        requestId: ctx.requestId,
      },
    });

    return result;
  });

  return {
    membershipId: updated.id,
    userId: updated.userId,
    fullName: updated.user.fullName,
    email: updated.user.email,
    role: updated.role.key,
    jobTitle: updated.jobTitle,
    status: updated.status,
    activatedAt: updated.activatedAt,
    createdAt: updated.createdAt,
    isOwner: false,
  };
}

// ---------------------------------------------------------------------------
// Registration tokens and QR
// ---------------------------------------------------------------------------

export interface RegistrationTokenSummary {
  id: string;
  tokenPrefix: string;
  label: string | null;
  expiresAt: Date;
  maxUses: number;
  usedCount: number;
  revokedAt: Date | null;
  createdAt: Date;
  active: boolean;
  state: "active" | "revoked" | "expired" | "exhausted";
}

export async function listRegistrationTokens(
  ctx: TenantContext,
): Promise<{ tokens: RegistrationTokenSummary[]; canManage: boolean }> {
  requirePermission(ctx, Permission.INTAKE_READ);

  const tokens = await prisma.registrationToken.findMany({
    where: { clinicId: ctx.clinicId, purpose: TokenPurpose.PATIENT_REGISTRATION },
    orderBy: { createdAt: "desc" },
    take: 25,
    select: {
      id: true,
      tokenPrefix: true,
      label: true,
      expiresAt: true,
      maxUses: true,
      usedCount: true,
      revokedAt: true,
      createdAt: true,
    },
  });

  const now = Date.now();
  return {
    tokens: tokens.map((token) => {
      const state =
        token.revokedAt !== null
          ? ("revoked" as const)
          : token.expiresAt.getTime() <= now
            ? ("expired" as const)
            : token.usedCount >= token.maxUses
              ? ("exhausted" as const)
              : ("active" as const);
      return {
        ...token,
        active: state === "active",
        state,
      };
    }),
    canManage: hasPermission(ctx, Permission.INTAKE_MANAGE),
  };
}

export async function createRegistrationToken(
  ctx: TenantContext,
  input: GenerateRegistrationTokenInput,
): Promise<RegistrationLink> {
  requirePermission(ctx, Permission.INTAKE_MANAGE);

  const now = new Date();
  const rawToken = generateToken();
  const expiresAt = new Date(
    now.getTime() + input.expiresInDays * 24 * 60 * 60 * 1000,
  );

  const record = await prisma.$transaction(async (tx) => {
    const token = await tx.registrationToken.create({
      data: {
        clinicId: ctx.clinicId,
        createdById: ctx.userId,
        tokenHash: hashToken(rawToken),
        tokenPrefix: tokenPrefix(rawToken),
        purpose: TokenPurpose.PATIENT_REGISTRATION,
        label: blankToNull(input.label),
        expiresAt,
        maxUses: input.maxUses,
      },
      select: { id: true },
    });

    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "clinic.registration_link.created",
        entityType: "registration_token",
        entityId: token.id,
        summary: "Registration link and QR code generated",
        changes: {
          tokenPrefix: tokenPrefix(rawToken),
          expiresAt: expiresAt.toISOString(),
          maxUses: input.maxUses,
        },
        requestId: ctx.requestId,
      },
    });

    return token;
  });

  return buildRegistrationLink({
    tokenId: record.id,
    token: rawToken,
    expiresAt,
    timezone: ctx.clinicTimezone,
  });
}

export async function revokeRegistrationToken(
  ctx: TenantContext,
  tokenId: string,
): Promise<void> {
  requirePermission(ctx, Permission.INTAKE_MANAGE);

  const token = await prisma.registrationToken.findUnique({
    where: { id: tokenId },
    select: { id: true, clinicId: true, revokedAt: true },
  });

  if (!token) {
    throw new NotFoundError("Registration link not found.");
  }
  if (token.clinicId !== ctx.clinicId) {
    await denyCrossClinic(ctx, token.clinicId, "registration_token", token.id);
  }
  if (token.revokedAt) {
    return;
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.registrationToken.update({
      where: { id: token.id },
      data: { revokedAt: now },
    });
    await tx.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "clinic.registration_link.revoked",
        entityType: "registration_token",
        entityId: token.id,
        summary: "Registration link revoked",
        requestId: ctx.requestId,
      },
    });
  });
}

export type RegistrationTokenValidation =
  | {
      ok: true;
      tokenId: string;
      clinic: {
        id: string;
        name: string;
        slug: string;
        timezone: string;
      };
    }
  | {
      ok: false;
      reason:
        | "invalid"
        | "expired"
        | "revoked"
        | "exhausted"
        | "clinic_unavailable";
    };

/**
 * Public token validation for `/register/[token]`. This is a real hash lookup
 * plus purpose, expiry, revocation, usage and clinic-status checks. Phase 3
 * will add the submission transaction; this route never accepts patient data.
 */
export async function validateRegistrationToken(
  rawToken: string,
  now: Date = new Date(),
): Promise<RegistrationTokenValidation> {
  if (!rawToken || rawToken.length < 16 || rawToken.length > 512) {
    return { ok: false, reason: "invalid" };
  }

  const token = await prisma.registrationToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: {
      clinic: {
        select: {
          id: true,
          name: true,
          slug: true,
          timezone: true,
          status: true,
          deletedAt: true,
        },
      },
    },
  });

  if (!token || token.purpose !== TokenPurpose.PATIENT_REGISTRATION) {
    return { ok: false, reason: "invalid" };
  }
  if (token.revokedAt) {
    return { ok: false, reason: "revoked" };
  }
  if (token.expiresAt.getTime() <= now.getTime()) {
    return { ok: false, reason: "expired" };
  }
  if (token.usedCount >= token.maxUses) {
    return { ok: false, reason: "exhausted" };
  }
  if (token.clinic.status !== "ACTIVE" || token.clinic.deletedAt) {
    return { ok: false, reason: "clinic_unavailable" };
  }

  return {
    ok: true,
    tokenId: token.id,
    clinic: {
      id: token.clinic.id,
      name: token.clinic.name,
      slug: token.clinic.slug,
      timezone: token.clinic.timezone,
    },
  };
}

// ---------------------------------------------------------------------------
// Dashboard overview (real counts only)
// ---------------------------------------------------------------------------

export interface ClinicOverviewData {
  totalPatients: number;
  newRegistrations: number;
  pendingSubmissions: number | null;
  incompleteForms: number | null;
  upcomingAppointments: number | null;
  activeStaff: number;
  recentActivity: Array<{
    id: string;
    action: string;
    summary: string | null;
    createdAt: Date;
  }>;
}

export async function getClinicOverview(
  ctx: TenantContext,
): Promise<ClinicOverviewData> {
  requirePermission(ctx, Permission.PATIENT_READ);

  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const canReadSubmissions = hasPermission(ctx, Permission.INTAKE_SUBMISSION_READ);
  const canReadIntake = hasPermission(ctx, Permission.INTAKE_READ);
  const canReadAppointments = hasPermission(ctx, Permission.APPOINTMENT_READ);

  const [
    totalPatients,
    newRegistrations,
    pendingSubmissions,
    incompleteForms,
    upcomingAppointments,
    activeStaff,
    recentActivity,
  ] = await Promise.all([
    prisma.patient.count({ where: { clinicId: ctx.clinicId, deletedAt: null } }),
    prisma.patient.count({
      where: {
        clinicId: ctx.clinicId,
        deletedAt: null,
        createdAt: { gte: thirtyDaysAgo },
      },
    }),
    canReadSubmissions
      ? prisma.formSubmission.count({
          where: { clinicId: ctx.clinicId, status: "SUBMITTED", deletedAt: null },
        })
      : Promise.resolve(null),
    canReadIntake
      ? prisma.formSubmission.count({
          where: { clinicId: ctx.clinicId, status: "DRAFT", deletedAt: null },
        })
      : Promise.resolve(null),
    canReadAppointments
      ? prisma.appointment.count({
          where: {
            clinicId: ctx.clinicId,
            deletedAt: null,
            status: { in: ["SCHEDULED", "CONFIRMED"] },
            scheduledStart: { gte: now },
          },
        })
      : Promise.resolve(null),
    prisma.clinicMembership.count({
      where: {
        clinicId: ctx.clinicId,
        deletedAt: null,
        status: "ACTIVE",
      },
    }),
    prisma.auditLog.findMany({
      where: { clinicId: ctx.clinicId },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        action: true,
        summary: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    totalPatients,
    newRegistrations,
    pendingSubmissions,
    incompleteForms,
    upcomingAppointments,
    activeStaff,
    recentActivity,
  };
}

/**
 * Owner-only password reset for a staff member. Needed because the self-service
 * reset flow depends on email, and this installation has no email driver yet: a
 * forgotten staff password was otherwise unrecoverable.
 */
export async function resetStaffPassword(
  ctx: TenantContext,
  input: { membershipId: string },
): Promise<{ temporaryPassword: string }> {
  requirePermission(ctx, Permission.CLINIC_STAFF_MANAGE);
  if (ctx.role !== Role.CLINIC_OWNER) {
    throw new ForbiddenError("Only the clinic owner can reset a staff password.");
  }

  const membership = await prisma.clinicMembership.findUnique({
    where: { id: input.membershipId },
    include: { role: { select: { key: true } }, user: { select: { id: true, email: true } } },
  });
  if (!membership) {
    throw new NotFoundError("Staff record not found.");
  }
  if (membership.clinicId !== ctx.clinicId) {
    await denyCrossClinic(ctx, membership.clinicId, "clinic_membership", membership.id);
  }
  if (membership.role.key === Role.CLINIC_OWNER || membership.userId === ctx.userId) {
    throw new ForbiddenError("Use the security page to change your own password.");
  }
  if (membership.role.key === Role.SUPER_ADMIN) {
    throw new ForbiddenError("Platform administrator access cannot be changed here.");
  }

  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let temporaryPassword = "";
  for (let i = 0; i < 14; i += 1) {
    temporaryPassword += alphabet[randomInt(alphabet.length)];
  }
  const passwordHash = await hashPassword(temporaryPassword);
  const now = new Date();

  await prisma.$transaction([
    prisma.user.update({ where: { id: membership.userId }, data: { passwordHash } }),
    prisma.userSession.updateMany({
      where: { userId: membership.userId, revokedAt: null },
      data: { revokedAt: now, revokedReason: "password_reset_by_owner" },
    }),
    prisma.auditLog.create({
      data: {
        clinicId: ctx.clinicId,
        actorUserId: ctx.userId,
        action: "user.password_reset_by_owner",
        entityType: "user",
        entityId: membership.userId,
        summary: "Clinic owner reset a staff password",
      },
    }),
  ]);

  return { temporaryPassword };
}
