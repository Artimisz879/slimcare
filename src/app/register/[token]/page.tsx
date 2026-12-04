import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { BrandMark } from "@/components/brand/brand-mark";
import { PatientIdentityForm } from "@/components/intake/patient-identity-form";
import { PublicRegistrationForm } from "@/components/intake/public-registration-form";
import { isGoogleSignInConfigured } from "@/modules/authentication/google";
import { getPublicIntakeForm } from "@/modules/intake/service";

export const metadata: Metadata = {
  title: "Patient registration",
  robots: { index: false, follow: false },
};

const REASON_COPY: Record<
  | "invalid"
  | "expired"
  | "revoked"
  | "exhausted"
  | "clinic_unavailable"
  | "no_published_form"
  | "form_disabled",
  { title: string; body: string }
> = {
  invalid: {
    title: "This registration link is not valid",
    body: "Check that you scanned the correct QR code or ask the clinic for a new link.",
  },
  expired: {
    title: "This registration link has expired",
    body: "Ask the clinic to generate a fresh registration link or QR code.",
  },
  revoked: {
    title: "This registration link was revoked",
    body: "The clinic has replaced this link. Ask reception for the current QR code.",
  },
  exhausted: {
    title: "This registration link is no longer available",
    body: "The link reached its usage limit. Ask the clinic for a fresh link.",
  },
  clinic_unavailable: {
    title: "This clinic is not accepting registrations",
    body: "Please contact the clinic directly for assistance.",
  },
  no_published_form: {
    title: "Registration is temporarily unavailable",
    body: "The clinic has not published a registration form yet. Please contact the clinic.",
  },
  form_disabled: {
    title: "Registration is closed",
    body: "The clinic has paused its registration form. Please contact the clinic directly to register.",
  },
};

function PublicFallback() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="card w-full max-w-md animate-pulse p-7">
        <div className="h-9 w-36 rounded bg-slate-200/70" />
        <div className="mt-8 h-6 w-56 rounded bg-slate-200/70" />
        <div className="mt-3 h-4 w-full rounded bg-slate-200/70" />
        <div className="mt-2 h-4 w-4/5 rounded bg-slate-200/70" />
        <div className="mt-8 h-36 rounded-xl bg-slate-100" />
      </div>
    </main>
  );
}

async function RegistrationPageContent({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const { token } = await params;
  const rawSearch = await searchParams;
  const wantsClinicalForm =
    (Array.isArray(rawSearch.form) ? rawSearch.form[0] : rawSearch.form) === "clinical";
  const result = await getPublicIntakeForm(token);

  if (!result.ok) {
    const copy = REASON_COPY[result.reason] ?? REASON_COPY.invalid;
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-6 flex justify-center">
            <BrandMark />
          </div>
          <section className="card p-7 text-center">
            <span
              aria-hidden="true"
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600"
            >
              <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
                <path
                  d="M12 8v4m0 4h.01M10.3 3.9 2.4 17.4A2 2 0 0 0 4.1 20h15.8a2 2 0 0 0 1.7-2.6L13.7 3.9a2 2 0 0 0-3.4 0Z"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <h1 className="mt-4 text-xl font-semibold text-slate-900">
              {copy.title}
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">{copy.body}</p>
            <Link href="/" className="btn-secondary mt-6">
              Back to SlimCare
            </Link>
          </section>
          <p className="mt-5 text-center text-xs text-slate-500">
            No personal information is collected on this page.
          </p>
        </div>
      </main>
    );
  }

  if (!wantsClinicalForm) {
    return (
      <PatientIdentityForm
        token={token}
        clinicName={result.clinic.name}
        consentTitle={result.form.consent.title}
        consentText={result.form.consent.text ?? null}
        googleEnabled={isGoogleSignInConfigured()}
      />
    );
  }

  return (
    <PublicRegistrationForm
      token={token}
      clinicName={result.clinic.name}
      clinicTimezone={result.clinic.timezone}
      formVersionId={result.form.formVersionId}
      formTitle={result.form.title}
      formDescription={result.form.description}
      sections={result.form.sections}
      consent={result.form.consent}
      fields={result.form.fields}
    />
  );
}

export default function RegisterPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PublicFallback />}>
      <RegistrationPageContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
