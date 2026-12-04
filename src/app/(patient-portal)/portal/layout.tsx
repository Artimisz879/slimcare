import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import { PortalSprig } from "@/components/portal/portal-sprig";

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
    <div className="portal-theme min-h-screen bg-canvas">
      <header className="portal-header">
        <span
          aria-hidden="true"
          className="portal-petal top-[-38px] left-[-24px] h-28 w-28 rotate-[18deg]"
        />
        <PortalSprig className="pointer-events-none absolute -top-2 right-[-18px] h-32 w-32 opacity-70" />
        <div className="relative mx-auto flex h-16 w-full max-w-2xl items-center justify-between px-4">
          <BrandMark />
          <span className="portal-pill px-3 py-1 text-[10px] font-semibold uppercase">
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
