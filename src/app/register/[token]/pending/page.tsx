import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { BrandMark } from "@/components/brand/brand-mark";

export const metadata: Metadata = {
  title: "Registration saved",
  robots: { index: false, follow: false },
};

async function PendingContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const raw = await searchParams;
  const code = (Array.isArray(raw.code) ? raw.code[0] : raw.code) ?? null;

  return (
    <section className="card p-7 text-center">
          <h1 className="text-xl font-semibold text-slate-900">You are registered</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Your clinic can see your details now. Portal sign-in is not switched on for
            this clinic yet, so reception will activate your access when you arrive.
          </p>
          {code ? (
            <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 font-mono text-sm text-slate-800">
              {code}
            </p>
          ) : null}
          <p className="mt-3 text-xs text-slate-500">
            Keep this code — the clinic uses it to find your record.
          </p>
      <Link href="/" className="btn-secondary mt-6">
        Back to SlimCare
      </Link>
    </section>
  );
}

function PendingFallback() {
  return (
    <section className="card animate-pulse p-7">
      <div className="h-6 w-40 rounded bg-slate-200/70" />
      <div className="mt-3 h-4 w-full rounded bg-slate-200/70" />
    </section>
  );
}

export default function RegistrationPendingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <BrandMark />
        </div>
        <Suspense fallback={<PendingFallback />}>
          <PendingContent searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
