import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { BrandMark } from "@/components/brand/brand-mark";
import { PlatformLoginForm } from "@/components/platform/platform-login-form";
import { getOptionalPlatformAuth } from "@/lib/auth/platform-guards";

export const metadata: Metadata = { title: "Platform sign in" };

async function RedirectIfSignedIn() {
  const auth = await getOptionalPlatformAuth();
  if (auth) {
    redirect("/platform/clinics");
  }
  return null;
}

export default function PlatformLoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <BrandMark />
        </div>
        <Suspense fallback={null}>
          <RedirectIfSignedIn />
        </Suspense>
        <PlatformLoginForm />
      </div>
    </main>
  );
}
