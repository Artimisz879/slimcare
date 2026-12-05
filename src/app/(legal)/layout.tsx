import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand/brand-mark";

/**
 * Shared chrome for the public legal pages (/privacy, /terms).
 * These pages must stay reachable without a session — Google verifies them
 * when the OAuth consent screen is reviewed.
 */
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-5 sm:px-6">
        <BrandMark />
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-brand-700"
        >
          Back to SlimCare
        </Link>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-16 sm:px-6">{children}</main>

      <footer className="mx-auto w-full max-w-3xl px-5 pb-10 text-xs leading-5 text-slate-500 sm:px-6">
        <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-200 pt-5">
          <Link href="/privacy" className="font-medium text-slate-600 hover:text-brand-700">
            Privacy policy
          </Link>
          <Link href="/terms" className="font-medium text-slate-600 hover:text-brand-700">
            Terms of service
          </Link>
          <Link href="/login" className="font-medium text-slate-600 hover:text-brand-700">
            Staff sign in
          </Link>
          <Link href="/portal/login" className="font-medium text-slate-600 hover:text-brand-700">
            Patient sign in
          </Link>
        </div>
        <p className="mt-4">
          SlimCare is operated by HUDA ZAINAL SHOP, No 18, Fasa 6/2, Kampung Baru
          Jenderam Hilir, 43800 Dengkil, Selangor, Malaysia.
        </p>
        <p className="mt-2">
          SlimCare is a clinic administration platform. It does not provide medical
          advice, diagnosis or treatment.
        </p>
      </footer>
    </div>
  );
}
