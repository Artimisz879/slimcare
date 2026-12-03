"use client";

import { useActionState } from "react";
import { addStaffAction } from "@/modules/clinics/actions";
import { initialClinicFormState } from "@/modules/clinics/form-state";

export function AddStaffForm({
  clinicSlug,
  roleOptions,
}: {
  clinicSlug: string;
  roleOptions: Array<{ value: string; label: string }>;
}) {
  const [state, formAction, pending] = useActionState(
    addStaffAction,
    initialClinicFormState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <section className="card mt-6 p-6">
      <h2 className="text-sm font-semibold text-slate-900">Add a staff member</h2>
      <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
        For this MVP the owner or administrator sets the initial password. Share
        it through a secure channel; the staff member can change it after signing
        in.
      </p>

      {state.status === "success" && state.message ? (
        <div
          role="status"
          className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-700"
        >
          {state.message}
        </div>
      ) : null}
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

        <div>
          <label htmlFor="staff-fullName" className="field-label">
            Full name
          </label>
          <input
            id="staff-fullName"
            name="fullName"
            type="text"
            required
            maxLength={120}
            className="field-input"
            aria-invalid={Boolean(errors.fullName)}
          />
          {errors.fullName ? <p className="field-error">{errors.fullName}</p> : null}
        </div>

        <div>
          <label htmlFor="staff-email" className="field-label">
            Email address
          </label>
          <input
            id="staff-email"
            name="email"
            type="email"
            autoComplete="off"
            required
            maxLength={254}
            className="field-input"
            aria-invalid={Boolean(errors.email)}
          />
          {errors.email ? <p className="field-error">{errors.email}</p> : null}
        </div>

        <div>
          <label htmlFor="staff-role" className="field-label">
            Role
          </label>
          <select
            id="staff-role"
            name="role"
            required
            className="field-input"
            defaultValue={roleOptions[0]?.value}
            aria-invalid={Boolean(errors.role)}
          >
            {roleOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {errors.role ? <p className="field-error">{errors.role}</p> : null}
        </div>

        <div>
          <label htmlFor="staff-jobTitle" className="field-label">
            Job title
          </label>
          <input
            id="staff-jobTitle"
            name="jobTitle"
            type="text"
            maxLength={80}
            className="field-input"
            placeholder="Optional"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="staff-password" className="field-label">
            Initial password
          </label>
          <input
            id="staff-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={10}
            maxLength={128}
            className="field-input"
            aria-invalid={Boolean(errors.password)}
          />
          <p className="mt-1.5 text-xs text-slate-500">
            At least 10 characters. Stored only as a bcrypt hash.
          </p>
          {errors.password ? <p className="field-error">{errors.password}</p> : null}
        </div>

        <div className="sm:col-span-2">
          <button type="submit" className="btn-primary !w-auto" disabled={pending}>
            {pending ? "Adding staff…" : "Add staff member"}
          </button>
        </div>
      </form>
    </section>
  );
}
