import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PatientLoginForm } from "@/components/portal/patient-login-form";
import { getOptionalPatientAuth } from "@/lib/auth/patient-guards";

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

export default function PatientLoginPage() {
  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <PatientLoginForm />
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
