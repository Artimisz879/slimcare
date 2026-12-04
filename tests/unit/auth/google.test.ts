import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  SignJWT,
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  type JWK,
} from "jose";
import {
  GoogleAuthError,
  buildGoogleAuthUrl,
  createPkcePair,
  exchangeCodeForIdToken,
  googleConfigFromEnv,
  verifyGoogleIdToken,
} from "@/modules/authentication/google";

/**
 * Google OIDC logic exercised against a locally generated key set — the same code
 * path as production, minus Google's servers. This is the part that must be right:
 * issuer, audience, expiry and nonce checks.
 */

const CLIENT_ID = "test-client.apps.googleusercontent.com";
const NONCE = "nonce-abc-123";
let privateKey: CryptoKey;
let jwks: ReturnType<typeof createLocalJWKSet>;

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  privateKey = pair.privateKey;
  const publicJwk = (await exportJWK(pair.publicKey)) as JWK;
  jwks = createLocalJWKSet({ keys: [{ ...publicJwk, kid: "test-key", alg: "RS256" }] });
});

async function signToken(
  overrides: Record<string, unknown> = {},
  options: { expiresIn?: string; issuer?: string; audience?: string } = {},
) {
  return new SignJWT({
    email: "patient@example.test",
    email_verified: true,
    name: "Patient Example",
    nonce: NONCE,
    ...overrides,
  })
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer(options.issuer ?? "https://accounts.google.com")
    .setAudience(options.audience ?? CLIENT_ID)
    .setSubject("google-subject-1")
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? "5m")
    .sign(privateKey);
}

describe("google config", () => {
  it("is disabled unless both the client id and secret exist", () => {
    expect(googleConfigFromEnv({})).toBeNull();
    expect(googleConfigFromEnv({ GOOGLE_CLIENT_ID: "x" })).toBeNull();
    expect(
      googleConfigFromEnv({ GOOGLE_CLIENT_ID: "x", GOOGLE_CLIENT_SECRET: "y" }),
    ).toBeNull();
  });

  it("derives the redirect URI from APP_BASE_URL", () => {
    const config = googleConfigFromEnv({
      GOOGLE_CLIENT_ID: "id.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "secret",
      APP_BASE_URL: "https://slimcare.artimisz.my/",
    });
    expect(config?.redirectUri).toBe("https://slimcare.artimisz.my/portal/auth/google/callback");
  });

  it("prefers an explicit GOOGLE_REDIRECT_URI", () => {
    const config = googleConfigFromEnv({
      GOOGLE_CLIENT_ID: "id",
      GOOGLE_CLIENT_SECRET: "secret",
      APP_BASE_URL: "https://example.test",
      GOOGLE_REDIRECT_URI: "https://preview.example.test/portal/auth/google/callback",
    });
    expect(config?.redirectUri).toBe("https://preview.example.test/portal/auth/google/callback");
  });
});

describe("pkce + authorization url", () => {
  it("produces a verifier and an S256 challenge", async () => {
    const { verifier, challenge } = await createPkcePair();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    const expected = Buffer.from(new Uint8Array(digest)).toString("base64url");
    expect(challenge).toBe(expected);
  });

  it("builds a URL with state, nonce, PKCE and only the minimal scopes", async () => {
    const { challenge } = await createPkcePair();
    const url = new URL(
      buildGoogleAuthUrl({
        config: {
          clientId: CLIENT_ID,
          clientSecret: "secret",
          redirectUri: "https://example.test/portal/auth/google/callback",
        },
        state: "state-1",
        nonce: NONCE,
        codeChallenge: challenge,
      }),
    );
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("state")).toBe("state-1");
    expect(url.searchParams.get("nonce")).toBe(NONCE);
    expect(url.searchParams.get("scope")).toBe("openid email profile");
    expect(url.searchParams.get("access_type")).toBe("online");
  });
});

describe("id token verification", () => {
  it("accepts a correctly signed token and returns the stable subject", async () => {
    const token = await signToken();
    const identity = await verifyGoogleIdToken({ idToken: token, clientId: CLIENT_ID, nonce: NONCE, jwks });
    expect(identity).toEqual({
      subject: "google-subject-1",
      email: "patient@example.test",
      emailVerified: true,
      name: "Patient Example",
    });
  });

  it("rejects a replayed token with the wrong nonce", async () => {
    const token = await signToken();
    await expect(
      verifyGoogleIdToken({ idToken: token, clientId: CLIENT_ID, nonce: "other-nonce", jwks }),
    ).rejects.toMatchObject({ code: "invalid_id_token" });
  });

  it("rejects a token minted for another client", async () => {
    const token = await signToken({}, { audience: "someone-else.apps.googleusercontent.com" });
    await expect(
      verifyGoogleIdToken({ idToken: token, clientId: CLIENT_ID, nonce: NONCE, jwks }),
    ).rejects.toBeInstanceOf(GoogleAuthError);
  });

  it("rejects a token from another issuer", async () => {
    const token = await signToken({}, { issuer: "https://evil.example.test" });
    await expect(
      verifyGoogleIdToken({ idToken: token, clientId: CLIENT_ID, nonce: NONCE, jwks }),
    ).rejects.toBeInstanceOf(GoogleAuthError);
  });

  it("rejects an expired token", async () => {
    const token = await new SignJWT({ email: "a@b.test", email_verified: true, nonce: NONCE })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setIssuer("https://accounts.google.com")
      .setAudience(CLIENT_ID)
      .setSubject("google-subject-1")
      .setIssuedAt(Math.floor(Date.now() / 1000) - 7200)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 3600)
      .sign(privateKey);
    await expect(
      verifyGoogleIdToken({ idToken: token, clientId: CLIENT_ID, nonce: NONCE, jwks }),
    ).rejects.toBeInstanceOf(GoogleAuthError);
  });

  it("rejects an unverified email address", async () => {
    const token = await signToken({ email_verified: false });
    await expect(
      verifyGoogleIdToken({ idToken: token, clientId: CLIENT_ID, nonce: NONCE, jwks }),
    ).rejects.toMatchObject({ code: "unverified_email" });
  });

  it("rejects a token signed by a different key", async () => {
    const other = await generateKeyPair("RS256");
    const token = await new SignJWT({ email: "a@b.test", email_verified: true, nonce: NONCE })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setIssuer("https://accounts.google.com")
      .setAudience(CLIENT_ID)
      .setSubject("google-subject-1")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(other.privateKey);
    await expect(
      verifyGoogleIdToken({ idToken: token, clientId: CLIENT_ID, nonce: NONCE, jwks }),
    ).rejects.toBeInstanceOf(GoogleAuthError);
  });
});

describe("authorization code exchange", () => {
  const config = {
    clientId: CLIENT_ID,
    clientSecret: "secret",
    redirectUri: "https://example.test/portal/auth/google/callback",
  };

  it("posts the code and verifier and returns the id token", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ id_token: "signed.jwt.token" }), { status: 200 }),
    ) as unknown as typeof fetch;

    const token = await exchangeCodeForIdToken({
      config,
      code: "auth-code",
      codeVerifier: "verifier-1",
      fetchImpl,
    });
    expect(token).toBe("signed.jwt.token");

    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://oauth2.googleapis.com/token");
    const body = new URLSearchParams(String(init.body));
    expect(body.get("code")).toBe("auth-code");
    expect(body.get("code_verifier")).toBe("verifier-1");
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("redirect_uri")).toBe(config.redirectUri);
  });

  it("fails loudly when Google rejects the code", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }),
    ) as unknown as typeof fetch;
    await expect(
      exchangeCodeForIdToken({ config, code: "x", codeVerifier: "y", fetchImpl }),
    ).rejects.toMatchObject({ code: "exchange_failed" });
  });

  it("fails when the response has no id token", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ access_token: "only-access" }), { status: 200 }),
    ) as unknown as typeof fetch;
    await expect(
      exchangeCodeForIdToken({ config, code: "x", codeVerifier: "y", fetchImpl }),
    ).rejects.toMatchObject({ code: "missing_id_token" });
  });
});
