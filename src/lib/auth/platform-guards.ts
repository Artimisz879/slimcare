import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getPlatformSessionTokenCookie } from "./platform-cookies";
import {
  findValidPlatformSession,
  type PlatformAuthContext,
} from "./platform-session";

export async function getOptionalPlatformAuth(): Promise<PlatformAuthContext | null> {
  await connection();
  const token = await getPlatformSessionTokenCookie();
  return findValidPlatformSession(token);
}

export async function requirePlatformAuth(): Promise<PlatformAuthContext> {
  const auth = await getOptionalPlatformAuth();
  if (!auth) {
    throw new Error("Platform authentication required.");
  }
  return auth;
}

/**
 * Page-level guard: unauthenticated platform requests go to the dedicated
 * platform sign-in, never the clinic login.
 */
export async function requirePlatformAuthPage(): Promise<PlatformAuthContext> {
  const auth = await getOptionalPlatformAuth();
  if (!auth) {
    redirect("/platform/login");
  }
  return auth;
}
