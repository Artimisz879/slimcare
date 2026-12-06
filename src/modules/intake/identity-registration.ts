import { Prisma } from "@/generated/prisma/client";
import {
  ConsentPurpose,
  IdentificationType,
  RegistrationStatus,
} from "@/generated/prisma/enums";
import prisma from "@/lib/database";
import { hashToken } from "@/lib/auth/token";
import { validateMalaysianIc, normalizeIcNumber } from "@/modules/patients/ic";
import {
  normalizeIdNumber,
  normalizeName,
  normalizePhoneMY,
} from "@/modules/intake/duplicate";
import {
  allocatePatientCode,
  createPatientFromDemographics,
  type PatientDemographics,
} from "@/modules/intake/service";

/**
 * Identity-only patient registration (QR → name, IC, phone, consent).
 *
 * Clinical details belong to the doctor's consultation, so this flow deliberately
 * does not create a form submission — it creates (or matches) the patient record,
 * records the privacy consent, consumes one use of the registration token and
 * hands the browser a short-lived claim that Google sign-in converts into an account.
 */

export class IdentityRegistrationError extends Error {
  constructor(
    readonly code:
      | "invalid_token"
      | "revoked_token"
      | "expired_token"
      | "exhausted_token"
      | "clinic_unavailable"
      | "validation",
    message: string,
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = "IdentityRegistrationError";
  }
}

export interface IdentityRegistrationInput {
  fullName: string;
  icNumber: string;
  phone: string;
  /** Optional: the mailbox the patient will use for Google sign-in. */
  email?: string;
  consentAccepted: boolean;
}

export interface IdentityRegistrationResult {
  patientId: string;
  clinicId: string;
  clinicName: string;
  clinicSlug: string;
  patientCode: string;
  /** True when an existing patient matched the IC — staff review the merge in the clinic. */
  matchedExisting: boolean;
}

const DEFAULT_NOTICE_VERSION = "privacy-2026-12";

export async function registerPatientIdentity(
  rawToken: string,
  input: IdentityRegistrationInput,
  meta: { ipHash?: string | null; userAgentHash?: string | null } = {},
): Promise<IdentityRegistrationResult> {
  const now = new Date();
  const tokenHash = hashToken(rawToken);

  const fieldErrors: Record<string, string> = {};
  const fullName = input.fullName.trim().replace(/\s+/g, " ");
  if (fullName.length < 2) fieldErrors.fullName = "Enter your full name as printed on your IC.";
  if (fullName.length > 120) fieldErrors.fullName = "Use at most 120 characters.";

  const ic = validateMalaysianIc(input.icNumber);
  if (!ic.ok) fieldErrors.icNumber = ic.error ?? "Enter a valid IC number.";

  const phone = input.phone.trim();
  const phoneNormalized = normalizePhoneMY(phone);
  if (!phoneNormalized) fieldErrors.phone = "Enter a Malaysian mobile number, e.g. 012-345 6789.";

  const email = (input.email ?? "").trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    fieldErrors.email = "Enter a valid email address, or leave it empty.";
  }

  if (!input.consentAccepted) {
    fieldErrors.consent = "Please accept the privacy notice to continue.";
  }
  if (Object.keys(fieldErrors).length > 0) {
    throw new IdentityRegistrationError(
      "validation",
      "Please check the highlighted fields.",
      fieldErrors,
    );
  }

  return prisma.$transaction(
    async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{
          id: string;
          clinic_id: string;
          purpose: string;
          expires_at: Date;
          revoked_at: Date | null;
          used_count: number;
          max_uses: number;
        }>
      >`
        SELECT id, clinic_id, purpose::text AS purpose, expires_at, revoked_at,
               used_count, max_uses
        FROM registration_tokens
        WHERE token_hash = ${tokenHash}
        FOR UPDATE
      `;
      const token = rows[0];
      if (!token || token.purpose !== "patient_registration") {
        throw new IdentityRegistrationError("invalid_token", "This registration link is not valid.");
      }
      if (token.revoked_at) {
        throw new IdentityRegistrationError("revoked_token", "This registration link was revoked.");
      }
      if (token.expires_at.getTime() <= now.getTime()) {
        throw new IdentityRegistrationError("expired_token", "This registration link has expired.");
      }
      if (token.used_count >= token.max_uses) {
        throw new IdentityRegistrationError(
          "exhausted_token",
          "This registration link is no longer available.",
        );
      }

      const clinic = await tx.clinic.findFirst({
        where: { id: token.clinic_id, deletedAt: null, status: "ACTIVE" },
        select: { id: true, name: true, slug: true },
      });
      if (!clinic) {
        throw new IdentityRegistrationError(
          "clinic_unavailable",
          "This clinic is not accepting registrations.",
        );
      }

      const normalizedIc = normalizeIcNumber(ic.normalized ?? "");
      const existing = await tx.patient.findFirst({
        where: {
          clinicId: clinic.id,
          idNumberNormalized: normalizedIc,
          deletedAt: null,
        },
        select: { id: true, patientCode: true },
      });

      const demographics: PatientDemographics = {
        fullName,
        normalizedName: normalizeName(fullName),
        idType: IdentificationType.NRIC,
        idNumber: ic.normalized ?? null,
        idNumberNormalized: normalizeIdNumber(ic.normalized) ?? normalizedIc,
        dateOfBirth: null,
        gender: null,
        phone,
        phoneNormalized,
        email: email || null,
        addressLine1: null,
        addressLine2: null,
        city: null,
        state: null,
        postcode: null,
      };

      const patient = existing
        ? { id: existing.id, patientCode: existing.patientCode }
        : await createPatientFromDemographics(tx, {
            clinicId: clinic.id,
            demographics,
          });

      if (!existing) {
        await tx.patient.update({
          where: { id: patient.id },
          data: { registrationStatus: RegistrationStatus.DRAFT, registrationSource: "patient_link" },
        });
      }

      await tx.patientConsent.create({
        data: {
          clinicId: clinic.id,
          patientId: patient.id,
          purpose: ConsentPurpose.PRIVACY_NOTICE,
          noticeVersion: DEFAULT_NOTICE_VERSION,
          granted: true,
          grantedAt: now,
          source: "patient_link",
          ipHash: meta.ipHash ?? null,
        },
      }).catch(async (error) => {
        if (error instanceof Prisma.PrismaClientKnownRequestError) return;
        throw error;
      });

      await tx.registrationToken.update({
        where: { id: token.id },
        data: { usedCount: { increment: 1 }, lastUsedAt: now },
      });

      await tx.auditLog.create({
        data: {
          clinicId: clinic.id,
          action: "patient.identity_registered",
          entityType: "patient",
          entityId: patient.id,
          patientId: patient.id,
          summary: existing
            ? "Patient identity registration matched an existing record"
            : "Patient identity registered from a QR link",
          changes: { matchedExisting: Boolean(existing) },
          ipHash: meta.ipHash ?? null,
          userAgentHash: meta.userAgentHash ?? null,
        },
      });

      return {
        patientId: patient.id,
        clinicId: clinic.id,
        clinicName: clinic.name,
        clinicSlug: clinic.slug,
        patientCode: patient.patientCode,
        matchedExisting: Boolean(existing),
      };
    },
    { timeout: 20_000 },
  );
}

/** Re-exported so the form and tests share one code path for IC normalisation. */
export { allocatePatientCode };
