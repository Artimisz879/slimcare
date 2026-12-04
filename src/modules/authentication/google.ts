import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

/**
 * Google OpenID Connect client for the patient portal.
 *
 * Server-side authorization-code flow with PKCE. Nothing here trusts the browser:
 * the `state`/`nonce` live in an encrypted HttpOnly cookie and the ID token is
 * verified against Google's JWKS with issuer, audience, expiry and nonce checks.
 *
 * Configure with GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET (and optionally
 * GOOGLE_REDIRECT_URI). When the client id or secret is missing the portal keeps
 * using the legacy phone+password form — it never fakes a Google sign-in.
 */

export const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
export const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
export const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
export const GOOGLE_SCOPES = ["openid", "email", "profile"];

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function googleConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): GoogleConfig | null {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  const baseUrl = env.APP_BASE_URL?.trim().replace(/\/+$/, "");
  const redirectUri =
    env.GOOGLE_REDIRECT_URI?.trim() ||
    (baseUrl ? `${baseUrl}/portal/auth/google/callback` : "");
  if (!redirectUri) return null;

  return { clientId, clientSecret, redirectUri };
}

export function isGoogleSignInConfigured(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return googleConfigFromEnv(env) !== null;
}

/** RFC 7636 PKCE pair. `verifier` stays server-side; only the challenge is public. */
export async function createPkcePair(): Promise<{
  verifier: string;
  challenge: string;
}> {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const verifier = base64url(bytes);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: base64url(new Uint8Array(digest)) };
}

export function randomToken(bytes = 16): string {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return base64url(buffer);
}

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function buildGoogleAuthUrl(input: {
  config: GoogleConfig;
  state: string;
  nonce: string;
  codeChallenge: string;
  loginHint?: string | null;
}): string {
  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set("client_id", input.config.clientId);
  url.searchParams.set("redirect_uri", input.config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GOOGLE_SCOPES.join(" "));
  url.searchParams.set("state", input.state);
  url.searchParams.set("nonce", input.nonce);
  url.searchParams.set("code_challenge", input.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("access_type", "online");
  url.searchParams.set("prompt", "select_account");
  if (input.loginHint) url.searchParams.set("login_hint", input.loginHint);
  return url.toString();
}

export class GoogleAuthError extends Error {
  constructor(
    message: string,
    readonly code:
      | "exchange_failed"
      | "missing_id_token"
      | "invalid_id_token"
      | "unverified_email",
  ) {
    super(message);
    this.name = "GoogleAuthError";
  }
}

export async function exchangeCodeForIdToken(input: {
  config: GoogleConfig;
  code: string;
  codeVerifier: string;
  fetchImpl?: typeof fetch;
}): Promise<string> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const body = new URLSearchParams({
    client_id: input.config.clientId,
    client_secret: input.config.clientSecret,
    code: input.code,
    code_verifier: input.codeVerifier,
    grant_type: "authorization_code",
    redirect_uri: input.config.redirectUri,
  });

  const response = await fetchImpl(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });

  if (!response.ok) {
    throw new GoogleAuthError("Google rejected the authorization code.", "exchange_failed");
  }
  const payload = (await response.json()) as { id_token?: string };
  if (!payload.id_token) {
    throw new GoogleAuthError("Google did not return an identity token.", "missing_id_token");
  }
  return payload.id_token;
}

export interface GoogleIdentity {
  subject: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
}

export async function verifyGoogleIdToken(input: {
  idToken: string;
  clientId: string;
  nonce: string;
  jwks?: JWTVerifyGetKey;
}): Promise<GoogleIdentity> {
  const jwks = input.jwks ?? createRemoteJWKSet(new URL(GOOGLE_JWKS_URL));

  let payload;
  try {
    const verified = await jwtVerify(input.idToken, jwks, {
      issuer: GOOGLE_ISSUERS,
      audience: input.clientId,
    });
    payload = verified.payload;
  } catch {
    throw new GoogleAuthError("The Google identity token is not valid.", "invalid_id_token");
  }

  if (!payload.sub) {
    throw new GoogleAuthError("The Google identity token has no subject.", "invalid_id_token");
  }
  // Nonce proves this token answers *our* request, not a replayed one.
  if (payload.nonce !== input.nonce) {
    throw new GoogleAuthError("The Google identity token does not match this sign-in.", "invalid_id_token");
  }
  const email = typeof payload.email === "string" ? payload.email : null;
  const emailVerified = payload.email_verified === true || payload.email_verified === "true";
  if (!email || !emailVerified) {
    throw new GoogleAuthError(
      "Use a Google account with a verified email address.",
      "unverified_email",
    );
  }

  return {
    subject: payload.sub,
    email,
    emailVerified,
    name: typeof payload.name === "string" ? payload.name : null,
  };
}
