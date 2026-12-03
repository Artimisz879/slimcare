import { connection } from "next/server";
import { redirect } from "next/navigation";
import { NotFoundError, UnauthenticatedError } from "./errors";
import { getPatientSessionTokenCookie } from "./patient-cookies";
import {
  findValidPatientSession,
  type PatientAuthContext,
} from "./patient-session";

/**
 * Patient-facing guards. These deliberately never fall back to the staff
 * session and never accept a patient id from a URL, query string, header or
 * cookie body. The only patient identity used by portal queries is the one
 * loaded from the server-side patient session row.
 */

export async function getOptionalPatientAuth(
  now: Date = new Date(),
): Promise<PatientAuthContext | null> {
  const token = await getPatientSessionTokenCookie();
  if (!token) {
    return null;
  }
  return findValidPatientSession(token, now);
}

export async function requirePatient(
  now: Date = new Date(),
): Promise<PatientAuthContext> {
  const auth = await getOptionalPatientAuth(now);
  if (!auth) {
    throw new UnauthenticatedError("Patient sign-in required.");
  }
  return auth;
}

/**
 * Explicit scope check for any future portal route that accepts a patient id.
 * Today the portal never takes one from the client; this function exists so a
 * tampered id is denied in one place and the rule is covered by tests.
 */
export function assertPortalPatientScope(
  auth: PatientAuthContext,
  requestedPatientId: string,
): void {
  if (
    requestedPatientId !== auth.patient.id ||
    auth.account.patientId !== requestedPatientId
  ) {
    throw new NotFoundError("Not found.");
  }
}

export async function loadPatientPageContext(): Promise<PatientAuthContext> {
  await connection();
  try {
    return await requirePatient();
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      redirect("/portal/login");
    }
    throw error;
  }
}
