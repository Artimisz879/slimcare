"use client";

import { useActionState } from "react";
import { updateClinicProfileAction } from "@/modules/clinics/actions";
import { initialClinicFormState } from "@/modules/clinics/form-state";
import type { ClinicProfile } from "@/modules/clinics/service";

const COMMON_TIMEZONES = [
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

function FieldError({ message }: { message?: string }) {
  return message ? <p className="field-error">{message}</p> : null;
}

export function ClinicSettingsForm({
  clinicSlug,
  profile,
  canEdit,
}: {
  clinicSlug: string;
  profile: ClinicProfile;
  canEdit: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    updateClinicProfileAction,
    initialClinicFormState,
  );

  const errors = state.fieldErrors ?? {};
  const timezones = COMMON_TIMEZONES.includes(profile.timezone)
    ? COMMON_TIMEZONES
    : [profile.timezone, ...COMMON_TIMEZONES];

  return (
    <form action={formAction} className="mt-6 space-y-6" noValidate>
      <input type="hidden" name="clinicSlug" value={clinicSlug} />

      {state.status === "success" && state.message ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-700"
        >
          {state.message}
        </div>
      ) : null}
      {state.status === "error" && state.message ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
        >
          {state.message}
        </div>
      ) : null}

      {!canEdit ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
          Your role can view the clinic profile but only the clinic owner can
          change it.
        </div>
      ) : null}

      <fieldset disabled={!canEdit} className="space-y-6 disabled:opacity-80">
        <section className="card p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Clinic identity
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Shown on the registration page, reports and staff workspace.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="name" className="field-label">
                Clinic name
              </label>
              <input
                id="name"
                name="name"
                type="text"
                required
                maxLength={120}
                defaultValue={profile.name}
                className="field-input"
                aria-invalid={Boolean(errors.name)}
              />
              <FieldError message={errors.name} />
            </div>
            <div>
              <label htmlFor="legalName" className="field-label">
                Legal / registered name
              </label>
              <input
                id="legalName"
                name="legalName"
                type="text"
                maxLength={160}
                defaultValue={profile.legalName ?? ""}
                className="field-input"
              />
              <FieldError message={errors.legalName} />
            </div>
            <div>
              <label htmlFor="registrationNo" className="field-label">
                Business registration no.
              </label>
              <input
                id="registrationNo"
                name="registrationNo"
                type="text"
                maxLength={60}
                defaultValue={profile.registrationNo ?? ""}
                className="field-input"
                placeholder="Optional"
              />
              <FieldError message={errors.registrationNo} />
            </div>
            <div>
              <label htmlFor="website" className="field-label">
                Website
              </label>
              <input
                id="website"
                name="website"
                type="url"
                maxLength={200}
                defaultValue={profile.website ?? ""}
                className="field-input"
                placeholder="https://"
                aria-invalid={Boolean(errors.website)}
              />
              <FieldError message={errors.website} />
            </div>
            <div>
              <label htmlFor="brandColor" className="field-label">
                Brand colour
              </label>
              <div className="mt-1.5 flex items-center gap-3">
                <input
                  id="brandColor"
                  name="brandColor"
                  type="color"
                  defaultValue={profile.brandColor}
                  className="h-10 w-14 cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
                />
                <span className="text-xs text-slate-500">
                  Used for workspace accents and future reports.
                </span>
              </div>
              <FieldError message={errors.brandColor} />
            </div>
          </div>
        </section>

        <section className="card p-6">
          <h2 className="text-sm font-semibold text-slate-900">Contact</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="email" className="field-label">
                Clinic email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                maxLength={254}
                defaultValue={profile.email ?? ""}
                className="field-input"
                aria-invalid={Boolean(errors.email)}
              />
              <FieldError message={errors.email} />
            </div>
            <div>
              <label htmlFor="phone" className="field-label">
                Contact number
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                maxLength={40}
                defaultValue={profile.phone ?? ""}
                className="field-input"
                aria-invalid={Boolean(errors.phone)}
              />
              <FieldError message={errors.phone} />
            </div>
          </div>
        </section>

        <section className="card p-6">
          <h2 className="text-sm font-semibold text-slate-900">Address</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="addressLine1" className="field-label">
                Address line 1
              </label>
              <input
                id="addressLine1"
                name="addressLine1"
                type="text"
                maxLength={160}
                defaultValue={profile.addressLine1 ?? ""}
                className="field-input"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="addressLine2" className="field-label">
                Address line 2
              </label>
              <input
                id="addressLine2"
                name="addressLine2"
                type="text"
                maxLength={160}
                defaultValue={profile.addressLine2 ?? ""}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="city" className="field-label">
                City
              </label>
              <input
                id="city"
                name="city"
                type="text"
                maxLength={80}
                defaultValue={profile.city ?? ""}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="state" className="field-label">
                State
              </label>
              <input
                id="state"
                name="state"
                type="text"
                maxLength={80}
                defaultValue={profile.state ?? ""}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="postcode" className="field-label">
                Postcode
              </label>
              <input
                id="postcode"
                name="postcode"
                type="text"
                maxLength={20}
                defaultValue={profile.postcode ?? ""}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="timezone" className="field-label">
                Timezone
              </label>
              <select
                id="timezone"
                name="timezone"
                defaultValue={profile.timezone}
                className="field-input"
                aria-invalid={Boolean(errors.timezone)}
              >
                {timezones.map((timezone) => (
                  <option key={timezone} value={timezone}>
                    {timezone}
                  </option>
                ))}
              </select>
              <FieldError message={errors.timezone} />
            </div>
          </div>
        </section>
      </fieldset>

      {canEdit ? (
        <div className="flex justify-end">
          <button type="submit" className="btn-primary !w-auto" disabled={pending}>
            {pending ? "Saving…" : "Save clinic profile"}
          </button>
        </div>
      ) : null}
    </form>
  );
}
