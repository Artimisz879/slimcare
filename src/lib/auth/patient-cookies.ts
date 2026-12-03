import { cookies } from "next/headers";
import {
  buildSessionCookieOptions,
  PATIENT_SESSION_COOKIE_NAME,
} from "./config";

/**
 * Patient portal cookie helpers. Kept in their own module so no staff route can
 * accidentally read or clear the patient session (and vice versa).
 */

export async function getPatientSessionTokenCookie(): Promise<string | null> {
  const store = await cookies();
  return store.get(PATIENT_SESSION_COOKIE_NAME)?.value ?? null;
}

export async function setPatientSessionCookie(
  token: string,
  expiresAt: Date,
): Promise<void> {
  const store = await cookies();
  store.set(
    PATIENT_SESSION_COOKIE_NAME,
    token,
    buildSessionCookieOptions(expiresAt),
  );
}

export async function clearPatientSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(PATIENT_SESSION_COOKIE_NAME, "", {
    ...buildSessionCookieOptions(new Date(0)),
    maxAge: 0,
  });
}
