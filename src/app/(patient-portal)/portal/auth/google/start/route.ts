import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  buildGoogleAuthUrl,
  createPkcePair,
  googleConfigFromEnv,
  randomToken,
} from "@/modules/authentication/google";
import {
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_TTL_SECONDS,
  REGISTRATION_CLAIM_COOKIE,
  openRegistrationClaim,
  sealOAuthState,
} from "@/modules/authentication/portal-oauth";
import { getPatientSessionTokenCookie } from "@/lib/auth/patient-cookies";
import { findValidPatientSession } from "@/lib/auth/patient-session";
import { getPublicOrigin, isProduction } from "@/lib/auth/config";
import { ClinicStatus } from "@/generated/prisma/enums";
import prisma from "@/lib/database";

/**
 * Starts the Google sign-in round-trip.
 *
 * Query flags:
 * - `mode=link`  → attach Google to the patient who is already signed in (legacy migration)
 * - `mode=register` → the browser holds a registration claim cookie from the QR flow
 * Default is a normal sign-in.
 */
export async function GET(request: Request) {
  const config = googleConfigFromEnv();
  const url = new URL(request.url);
  const requestedMode = url.searchParams.get("mode");
  const base = getPublicOrigin() || url.origin;

  if (!config) {
    return NextResponse.redirect(new URL("/portal/login?error=google_not_configured", base));
  }

  const store = await cookies();
  let mode: "signin" | "link" | "register" = "signin";
  let patientId: string | undefined;
  let clinicId: string | undefined;
  let accountId: string | undefined;
  /** `accept_existing` = the patient was told this email is already used at another clinic and chose to continue. */
  const returnTo = url.searchParams.get("accept_existing") === "1" ? "accept_existing" : undefined;

  if (requestedMode === "link") {
    const token = await getPatientSessionTokenCookie();
    const session = token ? await findValidPatientSession(token) : null;
    if (!session) {
      return NextResponse.redirect(new URL("/portal/login", base));
    }
    mode = "link";
    accountId = session.account.id;
    patientId = session.patient.id;
    clinicId = session.clinic.id;
  } else if (requestedMode === "register") {
    const claim = await openRegistrationClaim(store.get(REGISTRATION_CLAIM_COOKIE)?.value);
    if (!claim) {
      return NextResponse.redirect(new URL("/portal/login?error=claim_expired", base));
    }
    mode = "register";
    patientId = claim.patientId;
    clinicId = claim.clinicId;
  }

  const state = randomToken(24);
  const nonce = randomToken(24);
  const { verifier, challenge } = await createPkcePair();

  // The clinic chooser sends the patient back here with the clinic they picked.
  // Only an ACTIVE clinic is accepted, and it is used solely to scope which
  // patient record the verified email may attach to.
  const requestedClinic = url.searchParams.get("clinic");
  if (!clinicId && requestedClinic) {
    const clinic = await prisma.clinic.findFirst({
      where: { id: requestedClinic, status: ClinicStatus.ACTIVE },
      select: { id: true },
    });
    clinicId = clinic?.id;
  }

  const sealed = await sealOAuthState({
    state,
    nonce,
    verifier,
    mode,
    patientId,
    clinicId,
    accountId,
    returnTo,
  });

  store.set(OAUTH_STATE_COOKIE, sealed, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction(),
    path: "/portal",
    maxAge: OAUTH_STATE_TTL_SECONDS,
  });

  return NextResponse.redirect(
    buildGoogleAuthUrl({
      config,
      state,
      nonce,
      codeChallenge: challenge,
      loginHint: url.searchParams.get("login_hint"),
    }),
  );
}
