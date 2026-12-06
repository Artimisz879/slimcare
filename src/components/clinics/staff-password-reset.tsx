"use client";

import { useActionState } from "react";
import { resetStaffPasswordAction } from "@/modules/clinics/actions";
import {
  initialStaffPasswordResetState,
  type StaffPasswordResetState,
} from "@/modules/clinics/form-state";

/**
 * Owner-only. The self-service reset needs email, which this installation does
 * not send yet, so this is the only way back in for a staff member who forgets.
 */
export function StaffPasswordReset({
  clinicSlug,
  membershipId,
  staffName,
  disabledReason,
}: {
  clinicSlug: string;
  membershipId: string;
  staffName: string;
  disabledReason?: string;
}) {
  const [state, formAction, pending] = useActionState<
    StaffPasswordResetState,
    FormData
  >(resetStaffPasswordAction, initialStaffPasswordResetState);

  if (disabledReason) {
    return null;
  }

  return (
    <div className="mt-1">
      <form action={formAction}>
        <input type="hidden" name="clinicSlug" value={clinicSlug} />
        <input type="hidden" name="membershipId" value={membershipId} />
        <button
          type="submit"
          disabled={pending}
          className="text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-60"
          title={`Reset the password for ${staffName}`}
        >
          {pending ? "Resetting…" : "Reset password"}
        </button>
      </form>
      {state.status === "success" && state.temporaryPassword ? (
        <div className="mt-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-left">
          <p className="text-[11px] leading-4 text-amber-900">
            Temporary password for {staffName}:
          </p>
          <p className="mt-0.5 font-mono text-xs font-semibold text-amber-950">
            {state.temporaryPassword}
          </p>
          <p className="mt-1 text-[11px] leading-4 text-amber-800">
            Shown once. Share it directly; they must change it on next sign-in.
          </p>
        </div>
      ) : null}
      {state.status === "error" && state.message ? (
        <p className="mt-1 max-w-56 text-[11px] text-rose-600">{state.message}</p>
      ) : null}
    </div>
  );
}
