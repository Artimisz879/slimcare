import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { getAuthSecret } from "./config";

/**
 * IP addresses and user agents are stored only as keyed hashes so they can be
 * used for throttling/audit correlation without retaining raw network data
 * (ARCHITECTURE §10, logging hygiene).
 */
export function hashRequestValue(value: string, purpose: string): string {
  return createHmac("sha256", getAuthSecret())
    .update(`${purpose}:${value}`, "utf8")
    .digest("hex");
}

export interface RequestFingerprint {
  ipHash?: string;
  userAgentHash?: string;
}

export async function getRequestFingerprint(): Promise<RequestFingerprint> {
  const requestHeaders = await headers();

  const forwardedFor = requestHeaders.get("x-forwarded-for");
  const ip =
    forwardedFor?.split(",")[0]?.trim() ||
    requestHeaders.get("x-real-ip")?.trim() ||
    undefined;
  const userAgent = requestHeaders.get("user-agent")?.trim() || undefined;

  try {
    return {
      ipHash: ip ? hashRequestValue(ip, "ip") : undefined,
      userAgentHash: userAgent
        ? hashRequestValue(userAgent, "user-agent")
        : undefined,
    };
  } catch (error) {
    // A misconfigured AUTH_SECRET must not make sign-in impossible; throttling
    // then falls back to per-email counting only. Deployment env validation
    // will enforce a proper secret in a later phase.
    if (process.env.NODE_ENV !== "test") {
      console.warn(
        "Request fingerprinting disabled: AUTH_SECRET is missing or too short.",
        error instanceof Error ? error.message : undefined,
      );
    }
    return {};
  }
}
