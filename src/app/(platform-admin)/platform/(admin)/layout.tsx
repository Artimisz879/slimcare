import { Suspense, type ReactNode } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import { PlatformShell } from "@/components/platform/platform-shell";
import { requirePlatformAuthPage } from "@/lib/auth/platform-guards";

function PlatformFallback() {
  return (
    <div className="min-h-screen bg-canvas">
      <div className="flex h-16 items-center border-b border-slate-200/80 bg-white px-6">
        <BrandMark />
      </div>
      <div className="mx-auto w-full max-w-7xl animate-pulse px-6 py-8">
        <div className="h-8 w-56 rounded bg-slate-200/70" />
        <div className="card mt-6 h-48" />
      </div>
    </div>
  );
}

async function PlatformLayoutInner({ children }: { children: ReactNode }) {
  const auth = await requirePlatformAuthPage();
  return (
    <PlatformShell
      fullName={auth.platformUser.fullName}
      email={auth.platformUser.email}
    >
      {children}
    </PlatformShell>
  );
}

export default function PlatformLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PlatformFallback />}>
      <PlatformLayoutInner>{children}</PlatformLayoutInner>
    </Suspense>
  );
}
