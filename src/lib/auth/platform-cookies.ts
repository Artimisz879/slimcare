import { cookies } from "next/headers";
import { buildSessionCookieOptions } from "./config";

export const PLATFORM_SESSION_COOKIE_NAME = "slimcare_platform_session";

export async function getPlatformSessionTokenCookie(): Promise<string | null> {
  const store = await cookies();
  return store.get(PLATFORM_SESSION_COOKIE_NAME)?.value ?? null;
}

export async function setPlatformSessionCookie(
  token: string,
  expiresAt: Date,
): Promise<void> {
  const store = await cookies();
  store.set(
    PLATFORM_SESSION_COOKIE_NAME,
    token,
    buildSessionCookieOptions(expiresAt),
  );
}

export async function clearPlatformSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(PLATFORM_SESSION_COOKIE_NAME, "", {
    ...buildSessionCookieOptions(new Date(0)),
    maxAge: 0,
  });
}
