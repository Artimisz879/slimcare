import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PatientLoginForm } from "@/components/portal/patient-login-form";
import { BrandMark } from "@/components/brand/brand-mark";
import { InstallApp } from "@/components/pwa/install-app";
import { getOptionalPatientAuth } from "@/lib/auth/patient-guards";
import { isGoogleSignInConfigured } from "@/modules/authentication/google";

export const metadata: Metadata = {
  title: "Patient sign in",
  robots: { index: false, follow: false },
};

type Query = Record<string, string | string[] | undefined>;

function pick(query: Query, key: string): string | null {
  const value = query[key];
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

async function RedirectIfSignedIn() {
  await connection();
  const auth = await getOptionalPatientAuth();
  if (auth) {
    redirect("/portal");
  }
  return null;
}

/** Code-driven banners stream in; the form below is static HTML. */
async function LoginBanners({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const query = await searchParams;
  const registered = Boolean(pick(query, "registered"));

  return (
    <>
      {registered ? (
        <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900">
          Your details are saved. Sign in with your phone number and password.
        </p>
      ) : null}
    </>
  );
}

export default function PatientLoginPage({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <div className="mx-auto w-full max-w-md">
        <div className="mb-5 flex justify-center">
          <BrandMark showWordmark wordmarkClassName="text-slate-900" />
        </div>
        <Suspense fallback={null}>
          <LoginBanners searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={<PatientLoginForm />}>
          <LoginForm searchParams={searchParams} />
        </Suspense>
        <div className="mt-4">
          <InstallApp />
        </div>
      </div>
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

/** Streamed so the error copy is per-code; the card itself is static. */
async function LoginForm({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  return (
    <PatientLoginForm
      googleEnabled={isGoogleSignInConfigured()}
      errorCode={pick(query, "error")}
    />
  );
}
