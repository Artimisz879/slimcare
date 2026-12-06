import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { BrandMark } from "@/components/brand/brand-mark";
import { MfaEnrollmentForm } from "@/components/auth/mfa-enrollment-form";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import prisma from "@/lib/database";
import { requireAuth } from "@/lib/auth/guards";
import { isAuthError, UnauthenticatedError } from "@/lib/auth/errors";
import { logoutAction } from "@/modules/authentication/actions";

export const metadata: Metadata = { title: "Security settings" };

async function SecurityContent() {
  // Prerender opt-out: requireAuth below validates the session against the
  // clock, which Cache Components flags as an unstable value.
  await connection();
  let auth;
  try {
    auth = await requireAuth();
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      redirect("/login");
    }
    if (isAuthError(error)) {
      return (
        <div className="card p-8 text-center">
          <h1 className="text-lg font-semibold text-slate-900">
            Access unavailable
          </h1>
          <Link href="/login" className="btn-secondary mt-6">
            Back to sign in
          </Link>
        </div>
      );
    }
    throw error;
  }

  const [user, membership] = await Promise.all([
    prisma.user.findUnique({
      where: { id: auth.user.id },
      select: {
        email: true,
        fullName: true,
        mfaEnabled: true,
        lastLoginAt: true,
      },
    }),
    prisma.clinicMembership.findFirst({
      where: {
        userId: auth.user.id,
        status: "ACTIVE",
        deletedAt: null,
        clinic: { status: "ACTIVE", deletedAt: null },
      },
      include: { clinic: { select: { slug: true, name: true, timezone: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  if (!user) {
    redirect("/login");
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-8">
      <header className="flex items-center justify-between gap-4">
        <BrandMark />
        <form action={logoutAction}>
          <button type="submit" className="btn-secondary !py-2">
            Sign out
          </button>
        </form>
      </header>

      <nav className="mt-6 text-sm text-slate-500">
        {membership ? (
          <Link
            href={`/c/${membership.clinic.slug}`}
            className="font-medium text-brand-700 hover:text-brand-800"
          >
            ← Back to {membership.clinic.name}
          </Link>
        ) : (
          <Link
            href="/login"
            className="font-medium text-brand-700 hover:text-brand-800"
          >
            ← Back
          </Link>
        )}
      </nav>

      <main className="mt-6">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Security settings
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Signed in as {user.fullName} ({user.email}).
        </p>

        <section className="card mt-6 p-6">
          <h2 className="text-sm font-semibold text-slate-900">Password</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Change the password you use to sign in. Other devices are signed out
            when you save.
          </p>
          <ChangePasswordForm />
        </section>

        <section className="card mt-4 p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Two-factor authentication
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Add a time-based one-time password (TOTP) app as a second factor.
            Enforcement for clinic owners and administrators is planned as later
            hardening.
          </p>
          <MfaEnrollmentForm enabled={user.mfaEnabled} />
        </section>

        <section className="card mt-4 p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Recent sign-in
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Last successful sign-in:{" "}
            {user.lastLoginAt
              ? new Intl.DateTimeFormat("en-MY", {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: membership?.clinic.timezone ?? "Asia/Kuala_Lumpur",
                }).format(user.lastLoginAt)
              : "recorded on your next sign-in"}
            .
          </p>
        </section>
      </main>
    </div>
  );
}

function SecurityFallback() {
  return (
    <div className="mx-auto w-full max-w-2xl animate-pulse px-6 py-8">
      <div className="h-9 w-40 rounded bg-slate-200/70" />
      <div className="card mt-12 h-48" />
      <div className="card mt-4 h-24" />
    </div>
  );
}

export default function SecurityPage() {
  return (
    <Suspense fallback={<SecurityFallback />}>
      <SecurityContent />
    </Suspense>
  );
}
