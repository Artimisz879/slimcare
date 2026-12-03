import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand/brand-mark";

export const metadata: Metadata = {
  title: "Patient portal",
  robots: { index: false, follow: false },
};

export default function PatientPortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex h-16 w-full max-w-2xl items-center justify-between px-4">
          <BrandMark />
          <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-brand-700 uppercase">
            Patient portal
          </span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl px-4 py-6 pb-24 sm:py-8">
        {children}
      </main>
    </div>
  );
}
