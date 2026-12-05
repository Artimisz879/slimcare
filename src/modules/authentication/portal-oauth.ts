import { EncryptJWT, jwtDecrypt } from "jose";
import { createHash } from "node:crypto";
import { getAuthSecret } from "@/lib/auth/config";

/**
 * The OAuth round-trip carries three secrets: the CSRF `state`, the ID-token
 * `nonce` and the PKCE `verifier`. They travel in one encrypted, HttpOnly cookie
 * so the browser can neither read nor tamper with them, and nothing sensitive
 * ends up in a URL or a server log.
 */

export const OAUTH_STATE_COOKIE = "slimcare_google_state";
export const OAUTH_STATE_TTL_SECONDS = 10 * 60;

export interface OAuthStatePayload {
  state: string;
  nonce: string;
  verifier: string;
  /** sign-in: existing identity · link: attach to the signed-in patient · register: new patient from a QR token */
  mode: "signin" | "link" | "register";
  patientId?: string;
  clinicId?: string;
  accountId?: string;
  returnTo?: string;
}

function encryptionKey(): Uint8Array {
  // Derive a fixed-length AES key from the app secret: no new secret to rotate.
  return new Uint8Array(createHash("sha256").update(`slimcare-oauth:${getAuthSecret()}`).digest());
}

export async function sealOAuthState(payload: OAuthStatePayload): Promise<string> {
  return new EncryptJWT({ ...payload })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt()
    .setExpirationTime(`${OAUTH_STATE_TTL_SECONDS}s`)
    .encrypt(encryptionKey());
}

export async function openOAuthState(token: string | undefined): Promise<OAuthStatePayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtDecrypt(token, encryptionKey());
    if (
      typeof payload.state !== "string" ||
      typeof payload.nonce !== "string" ||
      typeof payload.verifier !== "string" ||
      (payload.mode !== "signin" && payload.mode !== "link" && payload.mode !== "register")
    ) {
      return null;
    }
    return {
      state: payload.state,
      nonce: payload.nonce,
      verifier: payload.verifier,
      mode: payload.mode,
      patientId: typeof payload.patientId === "string" ? payload.patientId : undefined,
      clinicId: typeof payload.clinicId === "string" ? payload.clinicId : undefined,
      accountId: typeof payload.accountId === "string" ? payload.accountId : undefined,
      returnTo: typeof payload.returnTo === "string" ? payload.returnTo : undefined,
    };
  } catch {
    return null;
  }
}

/** Registration claim: links a freshly registered patient to the Google sign-in. */
export const REGISTRATION_CLAIM_COOKIE = "slimcare_reg_claim";
export const REGISTRATION_CLAIM_TTL_SECONDS = 30 * 60;

export interface RegistrationClaim {
  clinicId: string;
  patientId: string;
}

export async function sealRegistrationClaim(claim: RegistrationClaim): Promise<string> {
  return new EncryptJWT({ ...claim })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt()
    .setExpirationTime(`${REGISTRATION_CLAIM_TTL_SECONDS}s`)
    .encrypt(encryptionKey());
}

export async function openRegistrationClaim(
  token: string | undefined,
): Promise<RegistrationClaim | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtDecrypt(token, encryptionKey());
    if (typeof payload.clinicId !== "string" || typeof payload.patientId !== "string") {
      return null;
    }
    return { clinicId: payload.clinicId, patientId: payload.patientId };
  } catch {
    return null;
  }
}

/**
 * Clinic chooser. A verified email that exists at more than one clinic is not an
 * error — the patient picks the clinic instead. The choice travels back in the
 * URL (clinic ids and names only, never patient data), sealed and short-lived.
 */
export const CLINIC_CHOICE_TTL_SECONDS = 10 * 60;

export interface ClinicChoice {
  /**
   * `choose` — the email exists at several clinics, pick one to open.
   * `registered_elsewhere` — a new registration is about to finish at one clinic while
   * the same email already has an account at another; tell the patient before we link.
   */
  kind: "choose" | "registered_elsewhere";
  clinics: { id: string; name: string }[];
  pendingClinic?: { id: string; name: string };
}

export async function sealClinicChoice(choice: ClinicChoice): Promise<string> {
  return new EncryptJWT({
    kind: choice.kind,
    clinics: choice.clinics,
    pendingClinic: choice.pendingClinic,
  })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt()
    .setExpirationTime(`${CLINIC_CHOICE_TTL_SECONDS}s`)
    .encrypt(encryptionKey());
}

export async function openClinicChoice(token: string | undefined): Promise<ClinicChoice | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtDecrypt(token, encryptionKey());
    const rows = payload.clinics;
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const clinics = rows.flatMap((row) => {
      if (typeof row !== "object" || row === null) return [];
      const candidate = row as { id?: unknown; name?: unknown };
      if (typeof candidate.id !== "string" || typeof candidate.name !== "string") return [];
      return [{ id: candidate.id, name: candidate.name }];
    });
    if (clinics.length !== rows.length) return null;
    const kind = payload.kind === "registered_elsewhere" ? "registered_elsewhere" : "choose";
    const pending = payload.pendingClinic as { id?: unknown; name?: unknown } | undefined;
    const pendingClinic =
      pending && typeof pending.id === "string" && typeof pending.name === "string"
        ? { id: pending.id, name: pending.name }
        : undefined;
    return { kind, clinics, pendingClinic };
  } catch {
    return null;
  }
}
