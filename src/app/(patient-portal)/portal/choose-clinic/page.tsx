import type { Metadata } from "next";
import Link from "next/link";
import { openClinicChoice } from "@/modules/authentication/portal-oauth";

export const metadata: Metadata = {
  title: "Choose your clinic",
  robots: { index: false, follow: false },
};

/**
 * Two situations land here, both driven by a sealed ten-minute token:
 *
 * - `choose` — a verified email exists at several clinics; the patient picks the one
 *   whose journal to open.
 * - `registered_elsewhere` — the patient is finishing a fresh registration here while
 *   the same email already has an account at another clinic. We name that clinic and
 *   they choose between signing in there and continuing here. Nothing is linked until
 *   they do.
 *
 * Only clinic names are rendered — never patient data, never ids in the markup.
 */
export default async function ChooseClinicPage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string | string[] }>;
}) {
  const query = await searchParams;
  const raw = Array.isArray(query.t) ? query.t[0] : query.t;
  const choice = await openClinicChoice(raw);
  const elsewhere = choice?.kind === "registered_elsewhere";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10">
      <section className="card p-6 sm:p-7">
        <p className="text-xs font-semibold tracking-[0.14em] text-brand-700 uppercase">
          Patient portal
        </p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
          {elsewhere ? "This email already has an account" : "Which clinic should we open?"}
        </h1>

        {choice && !elsewhere ? (
          <>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              This email is registered with more than one clinic. Pick the clinic whose
              journal you want to see — each clinic keeps its own record and its own
              sign-in.
            </p>
            <ul className="mt-5 space-y-2.5">
              {choice.clinics.map((clinic) => (
                <li key={clinic.id}>
                  <Link
                    href={`/portal/auth/google/start?clinic=${encodeURIComponent(clinic.id)}`}
                    className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none"
                  >
                    <span>{clinic.name}</span>
                    <span aria-hidden="true" className="text-brand-700">
                      →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs leading-5 text-slate-500">
              You may be asked to confirm the Google account again. That is expected.
            </p>
          </>
        ) : null}

        {choice && elsewhere ? (
          <>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              This Google account is already registered with{" "}
              <strong className="font-semibold text-slate-900">
                {choice.clinics.map((clinic) => clinic.name).join(", ")}
              </strong>
              .
              {choice.pendingClinic ? (
                <>
                  {" "}
                  You are about to register at{" "}
                  <strong className="font-semibold text-slate-900">
                    {choice.pendingClinic.name}
                  </strong>
                  .
                </>
              ) : null}{" "}
              Each clinic keeps its own record and its own sign-in.
            </p>

            <ul className="mt-5 space-y-2.5">
              {choice.clinics.map((clinic) => (
                <li key={clinic.id}>
                  <Link
                    href={`/portal/auth/google/start?clinic=${encodeURIComponent(clinic.id)}`}
                    className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none"
                  >
                    <span>Open my journal at {clinic.name}</span>
                    <span aria-hidden="true" className="text-brand-700">
                      →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>

            <Link
              href="/portal/auth/google/start?mode=register&accept_existing=1"
              className="btn-primary mt-3 w-full"
            >
              Continue registering here
            </Link>
            <p className="mt-3 text-xs leading-5 text-slate-500">
              Continuing creates a separate patient record here. Nothing from the other
              clinic is shared.
            </p>
          </>
        ) : null}

        {choice === null ? (
          <>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              This clinic selection has expired. Start again and we will ask which clinic
              to open.
            </p>
            <Link href="/portal/login" className="btn-primary mt-5 w-full">
              Back to sign in
            </Link>
          </>
        ) : null}
      </section>

      <p className="mt-6 text-center text-xs leading-5 text-slate-500">
        SlimCare is a clinic administration platform. It does not provide medical advice
        or diagnosis.
      </p>
    </main>
  );
}
