import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";

const pillars = [
  {
    title: "Digital intake",
    body: "Patients complete your clinic's questionnaire on their phone; answers land in one review queue.",
  },
  {
    title: "Organised records",
    body: "Demographics, history, measurements and documents stay together per patient and per clinic.",
  },
  {
    title: "Built for clinics",
    body: "Role-based access, audit trails and tenant isolation are part of the foundation, not an add-on.",
  },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <BrandMark />
        <Link href="/login" className="btn-secondary !w-auto">
          Staff sign in
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 py-16">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold tracking-wide text-brand-700 uppercase">
            Patient intake &amp; clinic management
          </p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
            Less paperwork.
            <br />
            More time with patients.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">
            SlimCare gives Malaysian clinics a secure workspace for patient
            registration, intake forms, consultations and progress tracking.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/login" className="btn-primary !w-auto px-5">
              Sign in to your clinic
            </Link>
            <a href="#how-it-works" className="btn-secondary">
              How it works
            </a>
          </div>
        </div>

        <div
          id="how-it-works"
          className="mt-16 grid gap-4 sm:grid-cols-3"
        >
          {pillars.map((pillar) => (
            <section key={pillar.title} className="card p-6">
              <h2 className="text-sm font-semibold text-slate-900">
                {pillar.title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {pillar.body}
              </p>
            </section>
          ))}
        </div>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-6 py-8 text-xs text-slate-500">
        SlimCare is a clinic administration platform. It does not provide
        medical advice or diagnosis.
      </footer>
    </div>
  );
}
