import prisma from "@/lib/database";
import { randomBytes } from "node:crypto";
import { ClinicStatus, IdentityProvider, PatientAccountStatus } from "@/generated/prisma/enums";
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
      | "clinic_choice_required"
      | "email_conflict"
      | "unverified_email"
      | "patient_not_found",
    message: string,
    /** Populated for `clinic_choice_required`: the clinics this email exists at. */
    readonly clinics?: { id: string; name: string }[],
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
    // A plain sign-in may attach the Google account to the one patient record that
    // carries this email — but only because Google verified it. The clinic keeps
    // the patient's clinical data; Google proves the mailbox, nothing else.
    if (input.mode !== "signin") {
      throw new GoogleLinkError("account_not_found", "No patient account is waiting for this sign-in.");
    }

    const email = identity.email?.trim();
    if (!email || !identity.emailVerified) {
      throw new GoogleLinkError(
        "unverified_email",
        "Use a Google account with a verified email address.",
      );
    }

    const matches = await prisma.patient.findMany({
      where: {
        email: { equals: email, mode: "insensitive" },
        deletedAt: null,
        archivedAt: null,
        clinic: { status: ClinicStatus.ACTIVE },
        ...(input.clinicId ? { clinicId: input.clinicId } : {}),
      },
      select: { id: true, clinicId: true, clinic: { select: { id: true, name: true } } },
      take: 5,
    });

    if (matches.length === 0) {
      // Masked so support can tell which address was tried without writing PII to logs.
      const at = email.indexOf("@");
      const masked = at > 0 ? `${email.slice(0, 2)}***${email.slice(at)}` : "***";
      throw new GoogleLinkError(
        "account_not_found",
        `No patient record uses ${masked}. Ask your clinic for a registration link.`,
      );
    }
    if (matches.length > 1) {
      const perClinic = new Map<string, { name: string; count: number }>();
      for (const row of matches) {
        const seen = perClinic.get(row.clinicId);
        perClinic.set(row.clinicId, {
          name: row.clinic.name,
          count: (seen?.count ?? 0) + 1,
        });
      }
      // Two records with the same email at ONE clinic is a data-entry mistake the
      // clinic has to resolve; the patient cannot choose their way out of it.
      const duplicated = [...perClinic.values()].find((row) => row.count > 1);
      if (duplicated) {
        throw new GoogleLinkError(
          "email_conflict",
          `This email is registered on more than one patient record at ${duplicated.name}. Contact the clinic so they can correct it.`,
        );
      }
      throw new GoogleLinkError(
        "clinic_choice_required",
        "This email is registered with more than one clinic. Choose the clinic you want to open.",
        [...perClinic.entries()].map(([id, row]) => ({ id, name: row.name })),
      );
    }

    patientId = matches[0].id;
    clinicId = matches[0].clinicId;

    const portalAccount = await prisma.patientLoginAccount.findFirst({
      where: { patientId, clinicId },
      select: { id: true, status: true },
    });
    if (!portalAccount) {
      throw new GoogleLinkError(
        "account_not_found",
        "No portal account exists for this patient yet. Ask your clinic for a registration link.",
      );
    }
    if (portalAccount.status !== PatientAccountStatus.ACTIVE) {
      throw new GoogleLinkError("account_suspended", "This portal account is not active.");
    }
  }

  const patient = await prisma.patient.findFirst({
    where: { id: patientId, clinicId, deletedAt: null, archivedAt: null },
    select: { id: true, phone: true, phoneNormalized: true, email: true },
  });
  if (!patient) {
    throw new GoogleLinkError("patient_not_found", "This patient record is not available.");
  }

  const alreadyBound = await prisma.patientIdentity.findFirst({
    where: { patientId, clinicId, provider: IdentityProvider.GOOGLE, revokedAt: null },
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

    // A registration that was abandoned before Google filled nothing in leaves the
    // record with no email, which makes every later email match fail. Fill it once,
    // and only when no other record at this clinic already claims that address.
    if (!patient.email && identity.emailVerified) {
      const clash = await tx.patient.findFirst({
        where: {
          clinicId,
          id: { not: patientId },
          email: { equals: identity.email, mode: "insensitive" },
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!clash) {
        await tx.patient.update({
          where: { id: patientId },
          data: { email: identity.email },
        });
      }
    }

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
            : input.mode === "link"
              ? "Google account linked from an authenticated patient session"
              : "Google account linked by verified email match",
        changes: {
          provider: "GOOGLE",
          mode: input.mode,
          ...(input.mode === "signin" ? { match: "verified_email" } : {}),
        },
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
