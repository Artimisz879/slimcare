"use client";

import { useActionState } from "react";
import { revokeRegistrationTokenAction } from "@/modules/clinics/actions";
import { initialClinicFormState } from "@/modules/clinics/form-state";

export function RevokeTokenButton({
  clinicSlug,
  tokenId,
}: {
  clinicSlug: string;
  tokenId: string;
}) {
  const [state, formAction, pending] = useActionState(
    revokeRegistrationTokenAction,
    initialClinicFormState,
  );

  return (
    <div>
      <form action={formAction}>
        <input type="hidden" name="clinicSlug" value={clinicSlug} />
        <input type="hidden" name="tokenId" value={tokenId} />
        <button
          type="submit"
          disabled={pending}
          className="text-xs font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-60"
        >
          {pending ? "Revoking…" : "Revoke"}
        </button>
      </form>
      {state.status === "error" && state.message ? (
        <p className="mt-1 text-xs text-rose-600">{state.message}</p>
      ) : null}
    </div>
  );
}
