"use client";

import { useActionState } from "react";
import { setClinicStatusAction } from "@/modules/platform/actions";
import { initialPlatformActionState } from "@/modules/platform/form-state";

export function ClinicStatusAction({
  clinicId,
  status,
}: {
  clinicId: string;
  status: string;
}) {
  const [state, formAction, pending] = useActionState(
    setClinicStatusAction,
    initialPlatformActionState,
  );

  const suspending = status === "ACTIVE";

  return (
    <div className="min-w-44">
      <form action={formAction} className="flex flex-col items-end gap-1.5">
        <input type="hidden" name="clinicId" value={clinicId} />
        <input
          type="hidden"
          name="intent"
          value={suspending ? "SUSPEND" : "ACTIVATE"}
        />
        {suspending ? (
          <input
            name="reason"
            type="text"
            maxLength={300}
            placeholder="Reason (optional)"
            className="w-full rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-700 focus:border-brand-500 focus:outline-none"
          />
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className={`text-xs font-semibold disabled:opacity-60 ${
            suspending
              ? "text-rose-600 hover:text-rose-700"
              : "text-brand-700 hover:text-brand-800"
          }`}
        >
          {pending
            ? "Saving…"
            : suspending
              ? "Suspend clinic"
              : "Reactivate clinic"}
        </button>
      </form>
      {state.status === "error" && state.message ? (
        <p className="mt-1 text-right text-xs text-rose-600">{state.message}</p>
      ) : null}
    </div>
  );
}
