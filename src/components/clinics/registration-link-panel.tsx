"use client";

import { useActionState, useState } from "react";
import { createRegistrationTokenAction } from "@/modules/clinics/actions";
import { initialRegistrationLinkState } from "@/modules/clinics/form-state";

export function RegistrationLinkPanel({ clinicSlug }: { clinicSlug: string }) {
  const [state, formAction, pending] = useActionState(
    createRegistrationTokenAction,
    initialRegistrationLinkState,
  );
  const [copied, setCopied] = useState(false);
  const errors = state.fieldErrors ?? {};

  async function copyLink() {
    if (!state.link) {
      return;
    }
    try {
      await navigator.clipboard.writeText(state.link.registrationUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="card mt-6 p-6">
      <h2 className="text-sm font-semibold text-slate-900">
        Generate a registration link
      </h2>
      <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
        The link and QR code are shown once. Only a SHA-256 hash is stored, so a
        lost link cannot be recovered — generate a new one instead.
      </p>

      {state.status === "error" && state.message ? (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
        >
          {state.message}
        </div>
      ) : null}

      {state.status === "success" && state.link ? (
        <div className="mt-5 rounded-xl border border-brand-200 bg-brand-50/40 p-5">
          <p className="text-sm font-semibold text-slate-900">
            New registration link
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Expires {state.link.expiresAtLabel}. Copy or print it now.
          </p>
          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={state.link.qrDataUrl}
              alt="Registration QR code"
              width={160}
              height={160}
              className="h-40 w-40 rounded-lg border border-white bg-white p-2 shadow-sm"
            />
            <div className="min-w-0 flex-1">
              <label htmlFor="registration-url" className="field-label">
                Registration URL
              </label>
              <input
                id="registration-url"
                readOnly
                value={state.link.registrationUrl}
                className="field-input font-mono text-xs"
                onFocus={(event) => event.currentTarget.select()}
              />
              <button
                type="button"
                onClick={copyLink}
                className="btn-secondary mt-2 !w-auto !py-2 text-xs"
              >
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <form action={formAction} className="mt-5 grid gap-4 sm:grid-cols-3" noValidate>
        <input type="hidden" name="clinicSlug" value={clinicSlug} />
        <div className="sm:col-span-2">
          <label htmlFor="token-label" className="field-label">
            Label
          </label>
          <input
            id="token-label"
            name="label"
            type="text"
            maxLength={80}
            placeholder="Front desk QR"
            className="field-input"
          />
        </div>
        <div>
          <label htmlFor="token-expiry" className="field-label">
            Valid for
          </label>
          <select
            id="token-expiry"
            name="expiresInDays"
            defaultValue="90"
            className="field-input"
          >
            <option value="30">30 days</option>
            <option value="90">90 days</option>
            <option value="180">180 days</option>
            <option value="365">365 days</option>
          </select>
          {errors.expiresInDays ? (
            <p className="field-error">{errors.expiresInDays}</p>
          ) : null}
        </div>
        <input type="hidden" name="maxUses" value="100000" />
        <div className="sm:col-span-3">
          <button type="submit" className="btn-primary !w-auto" disabled={pending}>
            {pending ? "Generating…" : "Generate link and QR"}
          </button>
        </div>
      </form>
    </section>
  );
}
