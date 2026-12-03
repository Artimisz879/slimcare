import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = { title: "Reset password" };

async function ResetForm({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <ResetPasswordForm token={token} />;
}

function ResetFallback() {
  return (
    <div className="card animate-pulse p-7 sm:p-8">
      <div className="h-7 w-52 rounded bg-slate-100" />
      <div className="mt-4 h-4 w-full rounded bg-slate-100" />
      <div className="mt-8 h-10 w-full rounded bg-slate-100" />
      <div className="mt-4 h-10 w-full rounded bg-slate-100" />
    </div>
  );
}

export default function ResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<ResetFallback />}>
      <ResetForm params={params} />
    </Suspense>
  );
}
