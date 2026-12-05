import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  GoogleAuthError,
  exchangeCodeForIdToken,
  googleConfigFromEnv,
  verifyGoogleIdToken,
} from "@/modules/authentication/google";
import {
  OAUTH_STATE_COOKIE,
  REGISTRATION_CLAIM_COOKIE,
  openOAuthState,
} from "@/modules/authentication/portal-oauth";
import {
  GoogleLinkError,
  signInWithGoogle,
} from "@/modules/authentication/patient-google";
import { setPatientSessionCookie } from "@/lib/auth/patient-cookies";
import { getPublicOrigin } from "@/lib/auth/config";

/**
 * Google redirect target. Every failure lands back on the patient login page with
 * a short reason code — never a stack trace, never the token itself.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const base = getPublicOrigin() || url.origin;
  const fail = (code: string) =>
    NextResponse.redirect(new URL(`/portal/login?error=${code}`, base));

  const config = googleConfigFromEnv();
  if (!config) return fail("google_not_configured");

  const store = await cookies();
  const state = await openOAuthState(store.get(OAUTH_STATE_COOKIE)?.value);
  store.delete(OAUTH_STATE_COOKIE);

  const returnedState = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  if (url.searchParams.get("error")) return fail("google_cancelled");
  if (!state || !returnedState || returnedState !== state.state) return fail("state_mismatch");
  if (!code) return fail("missing_code");

  let identity;
  try {
    const idToken = await exchangeCodeForIdToken({
      config,
      code,
      codeVerifier: state.verifier,
    });
    identity = await verifyGoogleIdToken({
      idToken,
      clientId: config.clientId,
      nonce: state.nonce,
    });
  } catch (error) {
    if (error instanceof GoogleAuthError) return fail(error.code);
    return fail("google_failed");
  }

  try {
    const result = await signInWithGoogle({
      identity,
      mode: state.mode,
      patientId: state.patientId,
      clinicId: state.clinicId,
      accountId: state.accountId,
    });

    await setPatientSessionCookie(result.token, result.expiresAt);
    if (state.mode === "register") store.delete(REGISTRATION_CLAIM_COOKIE);

    const notice =
      result.outcome === "registered"
        ? "Your SlimCare account is ready. Welcome."
        : result.outcome === "linked"
          ? "Google is now linked to your portal account."
          : "";
    const target = new URL("/portal", base);
    if (notice) target.searchParams.set("notice", notice);
    return NextResponse.redirect(target);
  } catch (error) {
    if (error instanceof GoogleLinkError) return fail(error.code);
    return fail("signin_failed");
  }
}
