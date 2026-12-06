"use client";

import { useActionState } from "react";
import { ShieldCheck } from "lucide-react";
import { initialIdentityFormState } from "@/modules/intake/identity-form-state";
import { submitIdentityRegistrationAction } from "@/modules/intake/identity-actions";

/**
 * Public registration: full name, IC, phone, consent. Nothing clinical.
 * Clinical detail is collected by the doctor during the first consultation.
 */
export function PatientIdentityForm({
  token,
  clinicName,
  consentTitle,
  consentText,
  googleEnabled,
}: {
  token: string;
  clinicName: string;
  consentTitle: string;
  consentText?: string | null;
  googleEnabled: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    submitIdentityRegistrationAction,
    initialIdentityFormState,
  );
  const errors = state.fieldErrors;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="token" value={token} />

      <div>
        <label htmlFor="fullName" className="field-label">
          Full name (as printed on your IC)
        </label>
        <input
          id="fullName"
          name="fullName"
          autoComplete="name"
          required
          maxLength={120}
          aria-invalid={Boolean(errors.fullName)}
          className="field-input"
          placeholder="e.g. Siti Farah binti Yusof"
        />
        {errors.fullName ? <p className="field-error">{errors.fullName}</p> : null}
      </div>

      <div>
        <label htmlFor="icNumber" className="field-label">
          IC number
        </label>
        <input
          id="icNumber"
          name="icNumber"
          inputMode="numeric"
          autoComplete="off"
          required
          aria-invalid={Boolean(errors.icNumber)}
          className="field-input"
          placeholder="920725-14-6632"
        />
        {errors.icNumber ? (
          <p className="field-error">{errors.icNumber}</p>
        ) : (
          <p className="mt-1 text-[11px] text-slate-500">
            Used to match you to your clinic record. Never shown in links or logs.
          </p>
        )}
      </div>

      <div>
        <label htmlFor="phone" className="field-label">
          Mobile number
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          aria-invalid={Boolean(errors.phone)}
          className="field-input"
          placeholder="012-345 6789"
        />
        {errors.phone ? (
          <p className="field-error">{errors.phone}</p>
        ) : (
          <p className="mt-1 text-[11px] text-slate-500">
            How {clinicName} reaches you about appointments.
          </p>
        )}
      </div>

      <div>
        <label htmlFor="email" className="field-label">
          Email <span className="font-normal text-slate-500">(optional)</span>
        </label>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={190}
          aria-invalid={Boolean(errors.email)}
          className="field-input"
          placeholder="you@gmail.com"
        />
        {errors.email ? (
          <p className="field-error">{errors.email}</p>
        ) : (
          <p className="mt-1 text-[11px] text-slate-500">
            {googleEnabled
              ? "Use the same Gmail address you will sign in with."
              : "Where your clinic can send your portal details."}
          </p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <p className="flex items-start gap-2 text-xs font-semibold text-slate-800">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          {consentTitle}
        </p>
        {consentText ? (
          <p className="mt-2 max-h-32 overflow-y-auto text-[11px] leading-5 whitespace-pre-line text-slate-600">
            {consentText}
          </p>
        ) : (
          <p className="mt-2 text-[11px] leading-5 text-slate-600">
            Your details are used to keep your clinic record and your portal account.
            They are not shared with other clinics or used for anything else.
          </p>
        )}
        <label className="mt-3 flex items-start gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            name="consent"
            required
            className="mt-0.5 h-4 w-4 rounded border-slate-300"
          />
          <span>I have read and accept the privacy notice.</span>
        </label>
        {errors.consent ? <p className="field-error mt-1">{errors.consent}</p> : null}
      </div>

      {state.status === "error" ? (
        <p role="alert" className="rounded-lg bg-rose-50 px-3.5 py-3 text-xs text-rose-800">
          {state.message}
        </p>
      ) : null}

      <button type="submit" className="btn-primary w-full" disabled={pending}>
        {pending ? "Saving…" : googleEnabled ? "Continue with Google" : "Create my registration"}
      </button>

      <p className="text-center text-[11px] leading-5 text-slate-500">
        {googleEnabled
          ? "Next step: sign in with Google to open your portal. No password to remember, and no clinical questions here — your doctor completes those at your visit."
          : "Your clinic will activate portal access for you. No clinical questions here — your doctor completes those at your visit."}
      </p>
    </form>
  );
}
