import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PatientLoginForm } from "@/components/portal/patient-login-form";
import { getOptionalPatientAuth } from "@/lib/auth/patient-guards";
import { isGoogleSignInConfigured } from "@/modules/authentication/google";

export const metadata: Metadata = {
  title: "Patient sign in",
  robots: { index: false, follow: false },
};

async function RedirectIfSignedIn() {
  await connection();
  const auth = await getOptionalPatientAuth();
  if (auth) {
    redirect("/portal");
  }
  return null;
}

export default async function PatientLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const pick = (key: string) => {
    const value = raw[key];
    return (Array.isArray(value) ? value[0] : value) ?? null;
  };

  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <PatientLoginForm
        googleEnabled={isGoogleSignInConfigured()}
        errorCode={pick("error")}
        notice={pick("registered") ? "Your details are saved. Sign in with Google to open your portal." : null}
      />
      <p className="mt-6 text-center text-xs leading-5 text-slate-500">
        Clinic staff sign in{" "}
        <Link href="/login" className="font-semibold text-brand-700">
          here
        </Link>
        .
      </p>
    </>
  );
}
