"use client";

import { useActionState } from "react";
import { cancelAppointmentAction } from "@/modules/appointments/actions";
import { initialAppointmentFormState } from "@/modules/appointments/form-state";

export function CancelAppointmentButton({
  clinicSlug,
  appointmentId,
  label = "Cancel",
}: {
  clinicSlug: string;
  appointmentId: string;
  label?: string;
}) {
  const [state, formAction, pending] = useActionState(
    cancelAppointmentAction,
    initialAppointmentFormState,
  );

  return (
    <form action={formAction} className="inline-flex flex-col items-start gap-1">
      <input type="hidden" name="clinicSlug" value={clinicSlug} />
      <input type="hidden" name="appointmentId" value={appointmentId} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 disabled:opacity-60"
      >
        {pending ? "Cancelling…" : label}
      </button>
      {state.status === "error" && state.message ? (
        <span role="alert" className="text-[10px] text-rose-700">
          {state.message}
        </span>
      ) : null}
    </form>
  );
}
