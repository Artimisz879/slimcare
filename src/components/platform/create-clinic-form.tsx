"use client";

import { useActionState } from "react";
import { createClinicAction } from "@/modules/platform/actions";
import { initialPlatformActionState } from "@/modules/platform/form-state";

const TIMEZONES = [
  "Asia/Kuala_Lumpur",
  "Asia/Kuching",
  "Asia/Singapore",
  "Asia/Jakarta",
  "Asia/Bangkok",
  "Asia/Manila",
  "Asia/Hong_Kong",
  "Asia/Taipei",
  "Asia/Shanghai",
  "Asia/Tokyo",
  "Asia/Seoul",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Australia/Sydney",
  "Europe/London",
  "UTC",
];

export function CreateClinicForm() {
  const [state, formAction, pending] = useActionState(
    createClinicAction,
    initialPlatformActionState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <section className="card mt-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Create a clinic workspace
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
            Manual onboarding for the billing sandbox: the clinic becomes active
            immediately, the owner receives a password you set here, and no
            payment is recorded. Subscription activation arrives in Phase 7.
          </p>
        </div>
        <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
          Manual onboarding
        </span>
      </div>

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
            {state.message}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Registration link expires {state.link.expiresAtLabel}. Share it with
            the clinic owner now; the token is shown once.
          </p>
          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={state.link.qrDataUrl}
              alt={`Registration QR code for ${state.link.clinicName}`}
              width={160}
              height={160}
              className="h-40 w-40 rounded-lg border border-white bg-white p-2 shadow-sm"
            />
            <div className="min-w-0 flex-1">
              <label htmlFor="created-registration-url" className="field-label">
                Registration URL
              </label>
              <input
                id="created-registration-url"
                readOnly
                value={state.link.registrationUrl}
                className="field-input font-mono text-xs"
                onFocus={(event) => event.currentTarget.select()}
              />
            </div>
          </div>
        </div>
      ) : null}

      <form action={formAction} className="mt-5 grid gap-4 sm:grid-cols-2" noValidate>
        <div>
          <label htmlFor="clinic-name" className="field-label">
            Clinic name
          </label>
          <input
            id="clinic-name"
            name="name"
            type="text"
            required
            maxLength={120}
            className="field-input"
            aria-invalid={Boolean(errors.name)}
          />
          {errors.name ? <p className="field-error">{errors.name}</p> : null}
        </div>
        <div>
          <label htmlFor="clinic-slug" className="field-label">
            Workspace URL
          </label>
          <div className="mt-1.5 flex items-center rounded-lg border border-slate-200 bg-white shadow-sm focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/10">
            <span className="pl-3.5 text-xs text-slate-400">/c/</span>
            <input
              id="clinic-slug"
              name="slug"
              type="text"
              required
              maxLength={63}
              placeholder="klinik-sehat"
              className="min-w-0 flex-1 rounded-lg border-0 bg-transparent px-2 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              aria-invalid={Boolean(errors.slug)}
            />
          </div>
          {errors.slug ? <p className="field-error">{errors.slug}</p> : null}
        </div>

        <div>
          <label htmlFor="clinic-timezone" className="field-label">
            Timezone
          </label>
          <select
            id="clinic-timezone"
            name="timezone"
            defaultValue="Asia/Kuala_Lumpur"
            className="field-input"
          >
            {TIMEZONES.map((timezone) => (
              <option key={timezone} value={timezone}>
                {timezone}
              </option>
            ))}
          </select>
          {errors.timezone ? <p className="field-error">{errors.timezone}</p> : null}
        </div>
        <div>
          <label htmlFor="owner-name" className="field-label">
            Owner full name
          </label>
          <input
            id="owner-name"
            name="ownerFullName"
            type="text"
            required
            maxLength={120}
            className="field-input"
            aria-invalid={Boolean(errors.ownerFullName)}
          />
          {errors.ownerFullName ? (
            <p className="field-error">{errors.ownerFullName}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="owner-email" className="field-label">
            Owner email
          </label>
          <input
            id="owner-email"
            name="ownerEmail"
            type="email"
            required
            maxLength={254}
            className="field-input"
            aria-invalid={Boolean(errors.ownerEmail)}
          />
          {errors.ownerEmail ? (
            <p className="field-error">{errors.ownerEmail}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="owner-password" className="field-label">
            Initial owner password
          </label>
          <input
            id="owner-password"
            name="ownerPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={10}
            maxLength={128}
            className="field-input"
            aria-invalid={Boolean(errors.ownerPassword)}
          />
          <p className="mt-1.5 text-xs text-slate-500">
            At least 10 characters, stored as a bcrypt hash. Share securely.
          </p>
          {errors.ownerPassword ? (
            <p className="field-error">{errors.ownerPassword}</p>
          ) : null}
        </div>

        <div className="sm:col-span-2">
          <button type="submit" className="btn-primary !w-auto" disabled={pending}>
            {pending ? "Creating clinic…" : "Create clinic and owner"}
          </button>
        </div>
      </form>
    </section>
  );
}
