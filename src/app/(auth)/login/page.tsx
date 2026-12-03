import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { Metadata } from "next";
import prisma from "@/lib/database";
import { getOptionalAuth } from "@/lib/auth/guards";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

async function RedirectIfSignedIn() {
  // Opt out of prerendering before session validation reads the clock
  // (same pattern as the patient/platform login pages).
  await connection();
  const auth = await getOptionalAuth();
  if (!auth) {
    return null;
  }

  const membership = await prisma.clinicMembership.findFirst({
    where: {
      userId: auth.user.id,
      status: "ACTIVE",
      deletedAt: null,
      clinic: { status: "ACTIVE", deletedAt: null },
    },
    include: { clinic: { select: { slug: true } } },
    orderBy: { createdAt: "asc" },
  });

  if (membership) {
    redirect(`/c/${membership.clinic.slug}`);
  }

  return null;
}

export default function LoginPage() {
  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>
      <LoginForm />
    </>
  );
}
