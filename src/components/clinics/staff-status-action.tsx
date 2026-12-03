"use client";

import { useActionState } from "react";
import { setStaffStatusAction } from "@/modules/clinics/actions";
import { initialClinicFormState } from "@/modules/clinics/form-state";

export function StaffStatusAction({
  clinicSlug,
  membershipId,
  status,
  disabledReason,
}: {
  clinicSlug: string;
  membershipId: string;
  status: string;
  disabledReason?: string;
}) {
  const [state, formAction, pending] = useActionState(
    setStaffStatusAction,
    initialClinicFormState,
  );

  if (disabledReason) {
    return <span className="text-xs text-slate-400">{disabledReason}</span>;
  }

  const nextStatus = status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";

  return (
    <div>
      <form action={formAction}>
        <input type="hidden" name="clinicSlug" value={clinicSlug} />
        <input type="hidden" name="membershipId" value={membershipId} />
        <input type="hidden" name="status" value={nextStatus} />
        <button
          type="submit"
          disabled={pending}
          className={`text-xs font-semibold disabled:opacity-60 ${
            nextStatus === "SUSPENDED"
              ? "text-rose-600 hover:text-rose-700"
              : "text-brand-700 hover:text-brand-800"
          }`}
        >
          {pending
            ? "Saving…"
            : nextStatus === "SUSPENDED"
              ? "Suspend access"
              : "Restore access"}
        </button>
      </form>
      {state.status === "error" && state.message ? (
        <p className="mt-1 max-w-48 text-xs text-rose-600">{state.message}</p>
      ) : null}
    </div>
  );
}
