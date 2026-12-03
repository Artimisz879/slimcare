import { randomUUID } from "node:crypto";
import { connection } from "next/server";
import prisma from "@/lib/database";
import { getSessionTokenCookie } from "./cookies";
import {
  ForbiddenError,
  NotFoundError,
  UnauthenticatedError,
} from "./errors";
import {
  assertRoleAllowed,
  permissionsForRole,
  type PermissionKey,
  type RoleKey,
} from "./roles";
import { findValidSession, setSessionClinic, type AuthContext } from "./session";

/**
 * Server-side authorization entry points.
 *
 * Every call re-loads the session and, for tenant routes, the active clinic
 * membership from PostgreSQL. Nothing here trusts a cookie, header, form field
 * or client-side role claim.
 */

export interface TenantContext {
  requestId: string;
  sessionId: string;
  userId: string;
  userEmail: string;
  userName: string;
  clinicId: string;
  clinicSlug: string;
  clinicName: string;
  clinicTimezone: string;
  membershipId: string;
  role: RoleKey;
  permissions: readonly PermissionKey[];
}

export async function getOptionalAuth(
  now?: Date,
): Promise<AuthContext | null> {
  // Opt the render out of prerendering before session validation reads the
  // clock (`new Date()`), which Cache Components flags as an unstable value.
  // Centralizing it here covers every staff route (pages only add their own
  // `connection()` when they read the clock before ever reaching this guard).
  await connection();
  const token = await getSessionTokenCookie();
  if (!token) {
    return null;
  }
  return findValidSession(token, now ?? new Date());
}

export async function requireAuth(now?: Date): Promise<AuthContext> {
  const auth = await getOptionalAuth(now);
  if (!auth) {
    throw new UnauthenticatedError();
  }
  return auth;
}

/**
 * Resolves a clinic from its route slug and verifies an active membership for
 * the authenticated user. Missing clinic or membership returns 404 so a
 * cross-tenant probe cannot distinguish "wrong clinic" from "does not exist".
 */
export async function resolveTenantContext(
  auth: AuthContext,
  clinicSlug: string,
): Promise<TenantContext> {
  const clinic = await prisma.clinic.findFirst({
    where: { slug: clinicSlug, deletedAt: null },
    select: {
      id: true,
      slug: true,
      name: true,
      timezone: true,
      status: true,
    },
  });

  if (!clinic) {
    throw new NotFoundError("Clinic not found.");
  }

  if (clinic.status !== "ACTIVE") {
    throw new ForbiddenError("This clinic is not currently available.");
  }

  const membership = await prisma.clinicMembership.findFirst({
    where: {
      clinicId: clinic.id,
      userId: auth.user.id,
      deletedAt: null,
    },
    include: {
      role: true,
      grants: { include: { permission: true } },
    },
  });

  if (!membership) {
    throw new NotFoundError("Clinic not found.");
  }

  if (membership.status !== "ACTIVE") {
    throw new ForbiddenError("Your clinic membership is not active.");
  }

  const role = membership.role.key;
  const permissions = new Set<PermissionKey>(permissionsForRole(role));
  for (const grant of membership.grants) {
    permissions.add(grant.permission.key);
  }

  if (auth.session.clinicId !== clinic.id) {
    void setSessionClinic(auth.session.id, clinic.id).catch(() => undefined);
  }

  return {
    requestId: randomUUID(),
    sessionId: auth.session.id,
    userId: auth.user.id,
    userEmail: auth.user.email,
    userName: auth.user.fullName,
    clinicId: clinic.id,
    clinicSlug: clinic.slug,
    clinicName: clinic.name,
    clinicTimezone: clinic.timezone,
    membershipId: membership.id,
    role,
    permissions: [...permissions],
  };
}

export async function requireTenant(
  clinicSlug: string,
): Promise<TenantContext> {
  const auth = await requireAuth();
  return resolveTenantContext(auth, clinicSlug);
}

export async function requireRole(
  clinicSlug: string,
  allowedRoles: readonly RoleKey[],
): Promise<TenantContext> {
  const ctx = await requireTenant(clinicSlug);
  assertRoleAllowed(ctx.role, allowedRoles);
  return ctx;
}

export function requireRoleFromContext(
  ctx: TenantContext,
  allowedRoles: readonly RoleKey[],
): TenantContext {
  assertRoleAllowed(ctx.role, allowedRoles);
  return ctx;
}

export function hasPermission(
  ctx: TenantContext,
  permission: PermissionKey,
): boolean {
  return ctx.permissions.includes(permission);
}

export function requirePermission(
  ctx: TenantContext,
  permission: PermissionKey,
): TenantContext {
  if (!hasPermission(ctx, permission)) {
    throw new ForbiddenError("You do not have permission to do that.");
  }
  return ctx;
}

/**
 * Use before loading any clinic-owned row by id. A mismatch is reported as 404
 * so the caller cannot learn that another clinic's record exists.
 */
export function ensureResourceClinic(
  ctx: TenantContext,
  resourceClinicId: string,
): void {
  if (ctx.clinicId !== resourceClinicId) {
    throw new NotFoundError("Not found.");
  }
}
