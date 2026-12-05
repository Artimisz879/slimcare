import Link from "next/link";
import { ArrowRight, HeartPulse, Stethoscope } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { InstallApp } from "@/components/pwa/install-app";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5 sm:px-6">
        <BrandMark />
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-brand-700"
        >
          Staff sign in
        </Link>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-16 sm:px-6">
        <h1 className="mt-4 max-w-2xl text-3xl font-semibold tracking-tight text-slate-900 text-balance sm:mt-10 sm:text-4xl">
          Welcome to SlimCare
        </h1>
        <p className="mt-3 max-w-xl text-base leading-7 text-slate-600">
          Choose where you want to go — your patient journal, or the clinic workspace.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 sm:gap-4">
          <section className="rounded-3xl border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-brand-50/60 p-5 shadow-sm">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600/10 text-brand-700">
              <HeartPulse className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-3 text-lg font-semibold tracking-tight text-slate-900">
              I&apos;m a patient
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Check in, follow your progress and see the next appointment your clinic
              has planned for you.
            </p>
            <Link
              href="/portal/login"
              className="btn-primary mt-4 !w-auto px-5"
              aria-describedby="patient-help"
            >
              Open my journal
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <p id="patient-help" className="mt-3 text-xs leading-5 text-slate-500">
              New patient? Scan the QR code at your clinic first, then sign in here.
            </p>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
              <Stethoscope className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-3 text-lg font-semibold tracking-tight text-slate-900">
              I&apos;m clinic staff
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              The intake queue, consultations, appointments and progress records for
              your clinic.
            </p>
            <Link href="/login" className="btn-secondary mt-4 !w-auto px-5">
              Staff sign in
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </section>
        </div>

        <div className="mt-4">
          <InstallApp />
        </div>

        <p className="mt-8 max-w-xl text-xs leading-5 text-slate-500">
          SlimCare is a clinic administration platform. It does not provide medical
          advice or diagnosis.
        </p>

        <nav
          aria-label="Legal"
          className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-slate-500"
        >
          <Link href="/privacy" className="hover:text-brand-700">
            Privacy policy
          </Link>
          <Link href="/terms" className="hover:text-brand-700">
            Terms of service
          </Link>
        </nav>
      </main>
    </div>
  );
}
