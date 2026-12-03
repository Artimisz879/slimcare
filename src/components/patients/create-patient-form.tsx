"use client";

import Link from "next/link";
import { useActionState } from "react";
import { createPatientAction } from "@/modules/patients/actions";
import { initialPatientFormState } from "@/modules/patients/form-state";

export function CreatePatientForm({ clinicSlug }: { clinicSlug: string }) {
  const [state, formAction, pending] = useActionState(
    createPatientAction,
    initialPatientFormState,
  );
  const errors = state.fieldErrors ?? {};

  if (state.status === "success" && state.patientId) {
    return (
      <section className="card mt-6 p-6">
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-700"
        >
          {state.message}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href={`/c/${clinicSlug}/patients/${state.patientId}?tab=overview`}
            className="btn-primary !w-auto"
          >
            Open patient profile
          </Link>
          <Link href={`/c/${clinicSlug}/patients`} className="btn-secondary">
            Back to directory
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="card mt-6 p-6">
      <h2 className="text-sm font-semibold text-slate-900">
        Patient details
      </h2>
      <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
        Walk-in records use the same validation rules as the public intake form.
        The patient code is allocated by the server; the source is recorded as
        staff-created.
      </p>

      {state.status === "error" && state.message ? (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
        >
          {state.message}
        </div>
      ) : null}

      <form action={formAction} className="mt-5 grid gap-4 sm:grid-cols-2" noValidate>
        <input type="hidden" name="clinicSlug" value={clinicSlug} />

        <div className="sm:col-span-2">
          <label htmlFor="patient-fullName" className="field-label">
            Full name
          </label>
          <input
            id="patient-fullName"
            name="fullName"
            type="text"
            required
            maxLength={120}
            autoComplete="off"
            className="field-input"
            aria-invalid={Boolean(errors.full_name)}
          />
          {errors.full_name ? <p className="field-error">{errors.full_name}</p> : null}
        </div>

        <div>
          <label htmlFor="patient-idType" className="field-label">
            Identification type
          </label>
          <select
            id="patient-idType"
            name="idType"
            required
            className="field-input"
            defaultValue="nric"
            aria-invalid={Boolean(errors.id_type)}
          >
            <option value="nric">NRIC (MyKad or MyKid)</option>
            <option value="passport">Passport</option>
            <option value="other">Other identification</option>
          </select>
          {errors.id_type ? <p className="field-error">{errors.id_type}</p> : null}
        </div>

        <div>
          <label htmlFor="patient-idNumber" className="field-label">
            Identification number
          </label>
          <input
            id="patient-idNumber"
            name="idNumber"
            type="text"
            required
            maxLength={40}
            autoComplete="off"
            className="field-input"
            aria-invalid={Boolean(errors.id_number)}
          />
          {errors.id_number ? <p className="field-error">{errors.id_number}</p> : null}
        </div>

        <div>
          <label htmlFor="patient-dateOfBirth" className="field-label">
            Date of birth
          </label>
          <input
            id="patient-dateOfBirth"
            name="dateOfBirth"
            type="date"
            required
            className="field-input"
            aria-invalid={Boolean(errors.date_of_birth)}
          />
          {errors.date_of_birth ? (
            <p className="field-error">{errors.date_of_birth}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="patient-gender" className="field-label">
            Gender
          </label>
          <select
            id="patient-gender"
            name="gender"
            required
            className="field-input"
            defaultValue=""
            aria-invalid={Boolean(errors.gender)}
          >
            <option value="" disabled>
              Choose an option
            </option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="other">Other</option>
            <option value="undisclosed">Prefer not to say</option>
          </select>
          {errors.gender ? <p className="field-error">{errors.gender}</p> : null}
        </div>

        <div>
          <label htmlFor="patient-phone" className="field-label">
            Phone number
          </label>
          <input
            id="patient-phone"
            name="phone"
            type="tel"
            required
            maxLength={40}
            placeholder="e.g. +60 12-345 6789"
            className="field-input"
            aria-invalid={Boolean(errors.phone)}
          />
          {errors.phone ? <p className="field-error">{errors.phone}</p> : null}
        </div>

        <div>
          <label htmlFor="patient-email" className="field-label">
            Email address <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="patient-email"
            name="email"
            type="email"
            maxLength={254}
            className="field-input"
            aria-invalid={Boolean(errors.email)}
          />
          {errors.email ? <p className="field-error">{errors.email}</p> : null}
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="patient-addressLine1" className="field-label">
            Address line 1
          </label>
          <input
            id="patient-addressLine1"
            name="addressLine1"
            type="text"
            required
            maxLength={160}
            className="field-input"
            aria-invalid={Boolean(errors.address_line1)}
          />
          {errors.address_line1 ? (
            <p className="field-error">{errors.address_line1}</p>
          ) : null}
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="patient-addressLine2" className="field-label">
            Address line 2 <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="patient-addressLine2"
            name="addressLine2"
            type="text"
            maxLength={160}
            className="field-input"
            aria-invalid={Boolean(errors.address_line2)}
          />
          {errors.address_line2 ? (
            <p className="field-error">{errors.address_line2}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="patient-city" className="field-label">
            City
          </label>
          <input
            id="patient-city"
            name="city"
            type="text"
            required
            maxLength={80}
            className="field-input"
            aria-invalid={Boolean(errors.city)}
          />
          {errors.city ? <p className="field-error">{errors.city}</p> : null}
        </div>

        <div>
          <label htmlFor="patient-state" className="field-label">
            State
          </label>
          <input
            id="patient-state"
            name="state"
            type="text"
            required
            maxLength={80}
            className="field-input"
            aria-invalid={Boolean(errors.state)}
          />
          {errors.state ? <p className="field-error">{errors.state}</p> : null}
        </div>

        <div>
          <label htmlFor="patient-postcode" className="field-label">
            Postcode <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="patient-postcode"
            name="postcode"
            type="text"
            maxLength={20}
            className="field-input"
            aria-invalid={Boolean(errors.postcode)}
          />
          {errors.postcode ? <p className="field-error">{errors.postcode}</p> : null}
        </div>

        <div>
          <label htmlFor="patient-preferredLanguage" className="field-label">
            Preferred language{" "}
            <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="patient-preferredLanguage"
            name="preferredLanguage"
            type="text"
            maxLength={40}
            placeholder="e.g. Bahasa Malaysia"
            className="field-input"
            aria-invalid={Boolean(errors.preferredLanguage)}
          />
          {errors.preferredLanguage ? (
            <p className="field-error">{errors.preferredLanguage}</p>
          ) : null}
        </div>

        <div className="sm:col-span-2">
          <button type="submit" className="btn-primary !w-auto" disabled={pending}>
            {pending ? "Creating patient…" : "Create patient"}
          </button>
        </div>
      </form>
    </section>
  );
}
