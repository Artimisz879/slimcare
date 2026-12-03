"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Building2 } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { platformLogoutAction } from "@/modules/platform/actions";

export function PlatformShell({
  fullName,
  email,
  children,
}: {
  fullName: string;
  email: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const clinicsActive = pathname.startsWith("/platform/clinics");

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <BrandMark />
            <nav className="hidden items-center gap-1 sm:flex" aria-label="Platform">
              <Link
                href="/platform/clinics"
                aria-current={clinicsActive ? "page" : undefined}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                  clinicsActive
                    ? "bg-brand-50 text-brand-800"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Building2 className="h-4 w-4" />
                Clinics
              </Link>
              <span className="rounded-lg px-3 py-2 text-sm text-slate-400">
                Plans · Phase 7
              </span>
              <span className="rounded-lg px-3 py-2 text-sm text-slate-400">
                Platform audit · Phase 7
              </span>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-slate-900">{fullName}</p>
              <p className="text-xs text-slate-500">{email}</p>
            </div>
            <Link
              href="/login"
              className="hidden text-xs font-medium text-brand-700 hover:text-brand-800 md:block"
            >
              Clinic sign-in
            </Link>
            <form action={platformLogoutAction}>
              <button type="submit" className="btn-secondary !px-3 !py-2 text-xs">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
