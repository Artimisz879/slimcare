import { cookies } from "next/headers";
import {
  buildSessionCookieOptions,
  SESSION_COOKIE_NAME,
} from "./config";

/**
 * Cookie helpers are separate from session policy so unit tests never need the
 * Next.js request context.
 */

export async function getSessionTokenCookie(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE_NAME)?.value ?? null;
}

export async function setSessionCookie(
  token: string,
  expiresAt: Date,
): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, token, buildSessionCookieOptions(expiresAt));
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, "", {
    ...buildSessionCookieOptions(new Date(0)),
    maxAge: 0,
  });
}
