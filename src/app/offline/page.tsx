import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "You are offline",
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
        You are offline
      </h1>
      <p className="mt-2 max-w-sm text-sm leading-6 text-slate-600">
        SlimCare needs a connection to show your journal. Reconnect and try again —
        nothing you entered has been lost.
      </p>
      <Link href="/portal" className="btn-primary mt-6 !w-auto">
        Try again
      </Link>
    </div>
  );
}
