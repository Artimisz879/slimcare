import Link from "next/link";
import type { AuthError } from "@/lib/auth/errors";

export function TenantAccessError({ error }: { error: AuthError }) {
  return (
    <div className="card mx-auto max-w-lg p-8 text-center">
      <h1 className="text-lg font-semibold text-slate-900">
        Clinic access unavailable
      </h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        {error.status === 403
          ? error.message
          : "Your account does not have active access to this clinic. If you believe this is a mistake, contact the clinic owner."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/login" className="btn-secondary">
          Back to sign in
        </Link>
        <Link href="/account/security" className="btn-secondary">
          Security settings
        </Link>
      </div>
    </div>
  );
}
