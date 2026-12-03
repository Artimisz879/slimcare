import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";

const assurances = [
  "Clinic-scoped access on every request",
  "Server-side sessions with expiry",
  "Audit events for sign-in activity",
];

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-brand-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -right-24 h-96 w-96 rounded-full bg-brand-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-brand-400/10 blur-3xl"
        />

        <div className="relative">
          <BrandMark
            showWordmark
            wordmarkClassName="text-white"
            className="focus-visible:ring-brand-300"
          />
          <h1 className="mt-16 max-w-md text-3xl leading-tight font-semibold tracking-tight">
            The calm workspace for clinic teams.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-6 text-brand-100/80">
            Patient intake, records and follow-up in one place — built for
            Malaysian weight-management and general practice clinics.
          </p>

          <ul className="mt-10 space-y-3">
            {assurances.map((item) => (
              <li
                key={item}
                className="flex items-start gap-3 text-sm text-brand-50/90"
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-500/20">
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    aria-hidden="true"
                    className="h-3.5 w-3.5 text-brand-200"
                  >
                    <path
                      d="M4.5 10.5l3.2 3.2 7.8-7.8"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative max-w-md text-xs leading-5 text-brand-200/60">
          SlimCare is an administrative platform. It does not diagnose
          conditions, recommend medication or replace clinician judgement.
        </p>
      </aside>

      <main className="flex flex-1 flex-col">
        <div className="flex items-center justify-between px-6 py-6 lg:justify-end">
          <div className="lg:hidden">
            <BrandMark />
          </div>
          <Link
            href="/"
            className="text-sm font-medium text-slate-500 transition hover:text-slate-800"
          >
            Back to home
          </Link>
        </div>

        <div className="flex flex-1 items-center justify-center px-6 pb-16">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </main>
    </div>
  );
}
