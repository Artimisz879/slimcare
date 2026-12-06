"use client";

import { useEffect } from "react";
import Link from "next/link";

/**
 * Branded fallback: without this file any thrown server error replaced the whole
 * app with Next's white "Application error" page.
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app-error]", error.digest ?? "", error.message);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-12">
      <div className="card p-7 text-center">
        <h1 className="text-lg font-semibold text-slate-900">
          Something went wrong on our side
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          The page could not be completed. Try again — if it keeps happening, tell
          your clinic and mention this code.
        </p>
        {error.digest ? (
          <p className="mt-3 font-mono text-xs text-slate-400">{error.digest}</p>
        ) : null}
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button type="button" onClick={reset} className="btn-primary">
            Try again
          </button>
          <Link href="/portal" className="btn-secondary">
            Back to my journal
          </Link>
        </div>
      </div>
    </main>
  );
}
