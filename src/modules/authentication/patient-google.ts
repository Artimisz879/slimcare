import prisma from "@/lib/database";
import { randomBytes } from "node:crypto";
import { IdentityProvider, PatientAccountStatus } from "@/generated/prisma/enums";
import { hashPassword } from "@/lib/auth/password";
import { createPatientSession } from "@/lib/auth/patient-session";
import type { GoogleIdentity } from "@/modules/authentication/google";

/**
 * Binding a verified Google identity to a clinic patient.
 *
 * Rules that matter for safety:
 * - Identity is keyed on Google `sub`, never on email or IC. A matching IC or phone
 *   is not proof of identity, so nothing here auto-links by those values.
 * - One patient may have at most one Google identity per clinic; one Google account
 *   may serve patients at several clinics (unique includes clinic_id).
 * - Linking inside a live session (`mode: "link"`) is the migration path for legacy
 *   phone/password patients; the registration claim (`mode: "register"`) is the only
 *   way a brand-new patient gets an account from the QR flow.
 */

export class GoogleLinkError extends Error {
  constructor(
    readonly code:
      | "already_linked"
      | "account_not_found"
      | "account_suspended"
      | "patient_not_found",
    message: string,
  ) {
    super(message);
    this.name = "GoogleLinkError";
  }
}

export interface GoogleSignInInput {
  identity: GoogleIdentity;
  mode: "signin" | "link" | "register";
  patientId?: string;
  clinicId?: string;
  accountId?: string;
  now?: Date;
}

export interface GoogleSignInResult {
  token: string;
  expiresAt: Date;
  accountId: string;
  patientId: string;
  clinicId: string;
  outcome: "signed_in" | "linked" | "registered";
}

export async function signInWithGoogle(
  input: GoogleSignInInput,
): Promise<GoogleSignInResult> {
  const now = input.now ?? new Date();
  const { identity } = input;

  const existing = await prisma.patientIdentity.findMany({
    where: { provider: IdentityProvider.GOOGLE, subject: identity.subject, revokedAt: null },
    select: { id: true, clinicId: true, patientId: true },
  });

  // A clinic-scoped request must match that clinic exactly; only an unscoped
  // sign-in may fall back to the single identity that exists.
  const target = input.clinicId
    ? existing.find((row) => row.clinicId === input.clinicId)
    : existing.length === 1
      ? existing[0]
      : undefined;

  if (existing.length > 0 && !target) {
    throw new GoogleLinkError(
      "already_linked",
      "This Google account is linked to a different clinic. Sign in from that clinic's own link.",
    );
  }

  if (target) {
    if (
      (input.mode === "register" || input.mode === "link") &&
      input.patientId &&
      target.patientId !== input.patientId
    ) {
      throw new GoogleLinkError(
        "already_linked",
        "This Google account is already linked to another patient record.",
      );
    }
    const account = await prisma.patientLoginAccount.findFirst({
      where: { patientId: target.patientId, clinicId: target.clinicId },
      select: { id: true, status: true },
    });
    if (!account) {
      throw new GoogleLinkError("account_not_found", "No portal account exists for this patient yet.");
    }
    if (account.status !== PatientAccountStatus.ACTIVE) {
      throw new GoogleLinkError("account_suspended", "This portal account is not active.");
    }

    await prisma.$transaction([
      prisma.patientIdentity.update({ where: { id: target.id }, data: { lastLoginAt: now } }),
      prisma.patientLoginAccount.update({
        where: { id: account.id },
        data: { lastLoginAt: now, email: identity.email ?? undefined },
      }),
      prisma.auditLog.create({
        data: {
          clinicId: target.clinicId,
          action: "patient.google_signin",
          entityType: "patient_identity",
          entityId: target.id,
          patientId: target.patientId,
          summary: "Patient signed in with Google",
          changes: { provider: "GOOGLE" },
        },
      }),
    ]);

    const session = await createPatientSession({ accountId: account.id, now });
    return {
      token: session.token,
      expiresAt: session.expiresAt,
      accountId: account.id,
      patientId: target.patientId,
      clinicId: target.clinicId,
      outcome: "signed_in",
    };
  }

  // No identity yet: only a claim (registration) or a live legacy session may create one.
  let patientId = input.patientId;
  let clinicId = input.clinicId;

  if (input.mode === "link") {
    if (!input.accountId) {
      throw new GoogleLinkError("account_not_found", "Sign in to link a Google account.");
    }
    const account = await prisma.patientLoginAccount.findUnique({
      where: { id: input.accountId },
      select: { id: true, patientId: true, clinicId: true, status: true },
    });
    if (!account) {
      throw new GoogleLinkError("account_not_found", "Sign in to link a Google account.");
    }
    if (account.status !== PatientAccountStatus.ACTIVE) {
      throw new GoogleLinkError("account_suspended", "This portal account is not active.");
    }
    patientId = account.patientId;
    clinicId = account.clinicId;
  }

  if (!patientId || !clinicId) {
    throw new GoogleLinkError("account_not_found", "No patient account is waiting for this sign-in.");
  }

  const patient = await prisma.patient.findFirst({
    where: { id: patientId, clinicId, deletedAt: null, archivedAt: null },
    select: { id: true, phone: true, phoneNormalized: true, email: true },
  });
  if (!patient) {
    throw new GoogleLinkError("patient_not_found", "This patient record is not available.");
  }

  const alreadyBound = await prisma.patientIdentity.findFirst({
    where: { patientId, provider: IdentityProvider.GOOGLE, revokedAt: null },
    select: { id: true },
  });
  if (alreadyBound) {
    throw new GoogleLinkError(
      "already_linked",
      "This patient record already has a Google account linked.",
    );
  }

  const randomPassword = randomBytes(32).toString("hex");
  const passwordHash = await hashPassword(randomPassword);

  const result = await prisma.$transaction(async (tx) => {
    const identityRow = await tx.patientIdentity.create({
      data: {
        clinicId,
        patientId,
        provider: IdentityProvider.GOOGLE,
        subject: identity.subject,
        email: identity.email,
        emailVerified: identity.emailVerified,
        lastLoginAt: now,
      },
      select: { id: true },
    });

    const account =
      (await tx.patientLoginAccount.findFirst({
        where: { patientId },
        select: { id: true },
      })) ??
      (await tx.patientLoginAccount.create({
        data: {
          clinicId,
          patientId,
          phone: patient.phone ?? "",
          phoneNormalized: patient.phoneNormalized ?? `google-${patientId.slice(0, 8)}`,
          email: identity.email,
          // Unusable password: the credential is Google. The column stays required and
          // is never populated with something a human could type.
          passwordHash,
          status: PatientAccountStatus.ACTIVE,
          lastLoginAt: now,
        },
        select: { id: true },
      }));

    await tx.auditLog.create({
      data: {
        clinicId,
        action: "patient.google_linked",
        entityType: "patient_identity",
        entityId: identityRow.id,
        patientId,
        summary:
          input.mode === "register"
            ? "Google account linked during patient registration"
            : "Google account linked from an authenticated patient session",
        changes: { provider: "GOOGLE", mode: input.mode },
      },
    });

    return account.id;
  });

  const session = await createPatientSession({ accountId: result, now });

  return {
    token: session.token,
    expiresAt: session.expiresAt,
    accountId: result,
    patientId,
    clinicId,
    outcome: input.mode === "register" ? "registered" : "linked",
  };
}

/** Google link status for the Profile screen (no tokens, no subject exposed). */
export async function getGoogleLinkStatus(patientId: string): Promise<{
  linked: boolean;
  email: string | null;
}> {
  const row = await prisma.patientIdentity.findFirst({
    where: { patientId, provider: IdentityProvider.GOOGLE, revokedAt: null },
    select: { email: true },
  });
  return { linked: Boolean(row), email: row?.email ?? null };
}
