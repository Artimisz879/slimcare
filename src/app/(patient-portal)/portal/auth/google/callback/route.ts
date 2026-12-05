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
  sealClinicChoice,
} from "@/modules/authentication/portal-oauth";
import { ClinicStatus } from "@/generated/prisma/enums";
import prisma from "@/lib/database";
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
    if (error instanceof GoogleAuthError) {
      console.error("[google-callback] auth", error.code);
      return fail(error.code);
    }
    console.error(
      "[google-callback] verify-failed",
      error instanceof Error ? `${error.name}: ${error.message}` : String(error),
    );
    return fail("google_failed");
  }

  try {
    // A patient registering at this clinic may already hold an account elsewhere with
    // the same verified email. Tell them and let them choose — never link silently.
    if (state.mode === "register" && state.clinicId && state.returnTo !== "accept_existing") {
      const googleEmail = identity.email?.trim();
      if (googleEmail && identity.emailVerified) {
        const elsewhere = await prisma.clinic.findMany({
          where: {
            status: ClinicStatus.ACTIVE,
            id: { not: state.clinicId },
            patients: {
              some: {
                email: { equals: googleEmail, mode: "insensitive" },
                deletedAt: null,
                archivedAt: null,
              },
            },
          },
          select: { id: true, name: true },
        });
        if (elsewhere.length > 0) {
          const pending = await prisma.clinic.findUnique({
            where: { id: state.clinicId },
            select: { id: true, name: true },
          });
          const choice = await sealClinicChoice({
            kind: "registered_elsewhere",
            clinics: elsewhere,
            pendingClinic: pending ?? undefined,
          });
          return NextResponse.redirect(
            new URL(`/portal/choose-clinic?t=${encodeURIComponent(choice)}`, base),
          );
        }
      }
    }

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
    if (error instanceof GoogleLinkError) {
      console.error("[google-callback] link", error.code, error.message);
      if (error.code === "clinic_choice_required" && error.clinics && error.clinics.length > 0) {
        const choice = await sealClinicChoice({ kind: "choose", clinics: error.clinics });
        return NextResponse.redirect(
          new URL(`/portal/choose-clinic?t=${encodeURIComponent(choice)}`, base),
        );
      }
      return fail(error.code);
    }
    console.error(
      "[google-callback] unhandled",
      error instanceof Error ? `${error.name}: ${error.message}` : String(error),
    );
    return fail("signin_failed");
  }
}
