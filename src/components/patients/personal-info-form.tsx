"use client";

import { useActionState } from "react";
import { updatePersonalInfoAction } from "@/modules/patients/actions";
import { initialPatientFormState } from "@/modules/patients/form-state";

export interface PersonalInfoDefaults {
  fullName: string;
  idType: string;
  idNumber: string;
  dateOfBirth: string;
  gender: string;
  phone: string;
  email: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postcode: string;
  preferredLanguage: string;
}

export function PersonalInfoForm({
  clinicSlug,
  patientId,
  defaults,
}: {
  clinicSlug: string;
  patientId: string;
  defaults: PersonalInfoDefaults;
}) {
  const [state, formAction, pending] = useActionState(
    updatePersonalInfoAction,
    initialPatientFormState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <section className="card p-6">
      <h2 className="text-sm font-semibold text-slate-900">Personal information</h2>
      <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
        Changes are validated on the server and written to this patient&apos;s
        activity history. Field names are audited; sensitive values are not
        copied into audit rows.
      </p>

      {state.status === "success" && state.message ? (
        <div
          role="status"
          className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-700"
        >
          {state.message}
        </div>
      ) : null}
      {state.status === "error" && state.message ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
        >
          {state.message}
        </div>
      ) : null}

      <form action={formAction} className="mt-5 grid gap-4 sm:grid-cols-2" noValidate>
        <input type="hidden" name="clinicSlug" value={clinicSlug} />
        <input type="hidden" name="patientId" value={patientId} />

        <div className="sm:col-span-2">
          <label htmlFor="personal-fullName" className="field-label">
            Full name
          </label>
          <input
            id="personal-fullName"
            name="fullName"
            type="text"
            required
            maxLength={120}
            defaultValue={defaults.fullName}
            className="field-input"
            aria-invalid={Boolean(errors.fullName)}
          />
          {errors.fullName ? <p className="field-error">{errors.fullName}</p> : null}
        </div>

        <div>
          <label htmlFor="personal-idType" className="field-label">
            Identification type
          </label>
          <select
            id="personal-idType"
            name="idType"
            defaultValue={defaults.idType}
            className="field-input"
          >
            <option value="">Not recorded</option>
            <option value="nric">NRIC (MyKad or MyKid)</option>
            <option value="passport">Passport</option>
            <option value="other">Other identification</option>
          </select>
        </div>

        <div>
          <label htmlFor="personal-idNumber" className="field-label">
            Identification number
          </label>
          <input
            id="personal-idNumber"
            name="idNumber"
            type="text"
            maxLength={40}
            autoComplete="off"
            defaultValue={defaults.idNumber}
            className="field-input"
            aria-invalid={Boolean(errors.idNumber)}
          />
          {errors.idNumber ? <p className="field-error">{errors.idNumber}</p> : null}
        </div>

        <div>
          <label htmlFor="personal-dateOfBirth" className="field-label">
            Date of birth
          </label>
          <input
            id="personal-dateOfBirth"
            name="dateOfBirth"
            type="date"
            defaultValue={defaults.dateOfBirth}
            className="field-input"
            aria-invalid={Boolean(errors.dateOfBirth)}
          />
          {errors.dateOfBirth ? (
            <p className="field-error">{errors.dateOfBirth}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="personal-gender" className="field-label">
            Gender
          </label>
          <select
            id="personal-gender"
            name="gender"
            defaultValue={defaults.gender}
            className="field-input"
          >
            <option value="">Not recorded</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="other">Other</option>
            <option value="undisclosed">Prefer not to say</option>
          </select>
        </div>

        <div>
          <label htmlFor="personal-phone" className="field-label">
            Phone number
          </label>
          <input
            id="personal-phone"
            name="phone"
            type="tel"
            maxLength={40}
            defaultValue={defaults.phone}
            className="field-input"
            aria-invalid={Boolean(errors.phone)}
          />
          {errors.phone ? <p className="field-error">{errors.phone}</p> : null}
        </div>

        <div>
          <label htmlFor="personal-email" className="field-label">
            Email address
          </label>
          <input
            id="personal-email"
            name="email"
            type="email"
            maxLength={254}
            defaultValue={defaults.email}
            className="field-input"
            aria-invalid={Boolean(errors.email)}
          />
          {errors.email ? <p className="field-error">{errors.email}</p> : null}
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="personal-addressLine1" className="field-label">
            Address line 1
          </label>
          <input
            id="personal-addressLine1"
            name="addressLine1"
            type="text"
            maxLength={160}
            defaultValue={defaults.addressLine1}
            className="field-input"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="personal-addressLine2" className="field-label">
            Address line 2
          </label>
          <input
            id="personal-addressLine2"
            name="addressLine2"
            type="text"
            maxLength={160}
            defaultValue={defaults.addressLine2}
            className="field-input"
          />
        </div>

        <div>
          <label htmlFor="personal-city" className="field-label">
            City
          </label>
          <input
            id="personal-city"
            name="city"
            type="text"
            maxLength={80}
            defaultValue={defaults.city}
            className="field-input"
          />
        </div>

        <div>
          <label htmlFor="personal-state" className="field-label">
            State
          </label>
          <input
            id="personal-state"
            name="state"
            type="text"
            maxLength={80}
            defaultValue={defaults.state}
            className="field-input"
          />
        </div>

        <div>
          <label htmlFor="personal-postcode" className="field-label">
            Postcode
          </label>
          <input
            id="personal-postcode"
            name="postcode"
            type="text"
            maxLength={20}
            defaultValue={defaults.postcode}
            className="field-input"
          />
        </div>

        <div>
          <label htmlFor="personal-preferredLanguage" className="field-label">
            Preferred language
          </label>
          <input
            id="personal-preferredLanguage"
            name="preferredLanguage"
            type="text"
            maxLength={40}
            defaultValue={defaults.preferredLanguage}
            className="field-input"
          />
        </div>

        <div className="sm:col-span-2">
          <button type="submit" className="btn-primary !w-auto" disabled={pending}>
            {pending ? "Saving…" : "Save personal information"}
          </button>
        </div>
      </form>
    </section>
  );
}
