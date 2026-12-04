"use client";

import { useActionState } from "react";
import {
  createAppointmentAction,
  rescheduleAppointmentAction,
} from "@/modules/appointments/actions";
import { initialAppointmentFormState } from "@/modules/appointments/form-state";

const TYPES = [
  { value: "CONSULTATION", label: "Consultation" },
  { value: "FOLLOW_UP", label: "Follow-up" },
  { value: "INITIAL", label: "First visit" },
  { value: "OTHER", label: "Other" },
] as const;

export function AppointmentForm({
  clinicSlug,
  patients,
  defaultDate,
  defaultTime = "10:00",
  appointmentId,
}: {
  clinicSlug: string;
  patients?: Array<{ id: string; label: string }>;
  defaultDate: string;
  defaultTime?: string;
  /** When set, the form reschedules this appointment instead of creating one. */
  appointmentId?: string;
}) {
  const action = appointmentId ? rescheduleAppointmentAction : createAppointmentAction;
  const [state, formAction, pending] = useActionState(action, initialAppointmentFormState);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="clinicSlug" value={clinicSlug} />
      {appointmentId ? (
        <input type="hidden" name="appointmentId" value={appointmentId} />
      ) : null}

      {state.status !== "idle" && state.message ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`rounded-lg border px-3.5 py-2.5 text-sm ${
            state.status === "error"
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {state.message}
        </p>
      ) : null}

      {patients && !appointmentId ? (
        <div>
          <label htmlFor="appt-patient" className="field-label">
            Patient
          </label>
          <select
            id="appt-patient"
            name="patientId"
            required
            defaultValue=""
            className="field-input mt-1.5 text-sm"
          >
            <option value="" disabled>
              Choose a patient
            </option>
            {patients.map((patient) => (
              <option key={patient.id} value={patient.id}>
                {patient.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="appt-date" className="field-label">
            Date
          </label>
          <input
            id="appt-date"
            name="date"
            type="date"
            required
            defaultValue={defaultDate}
            className="field-input mt-1.5 text-sm"
          />
        </div>
        <div>
          <label htmlFor="appt-time" className="field-label">
            Time
          </label>
          <input
            id="appt-time"
            name="time"
            type="time"
            required
            step={300}
            defaultValue={defaultTime}
            className="field-input mt-1.5 text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="appt-duration" className="field-label">
            Duration
          </label>
          <select
            id="appt-duration"
            name="durationMinutes"
            defaultValue="30"
            className="field-input mt-1.5 text-sm"
          >
            {[15, 20, 30, 45, 60, 90].map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes} minutes
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="appt-type" className="field-label">
            Type
          </label>
          <select
            id="appt-type"
            name="appointmentType"
            defaultValue="CONSULTATION"
            className="field-input mt-1.5 text-sm"
          >
            {TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="appt-reason" className="field-label">
          Reason (shown to the patient)
        </label>
        <input
          id="appt-reason"
          name="reason"
          maxLength={200}
          placeholder="e.g. Monthly review"
          className="field-input mt-1.5 text-sm"
        />
        <p className="mt-1 text-[11px] text-slate-500">
          Keep this general. Never put clinical details here — the patient sees it.
        </p>
      </div>

      <div>
        <label htmlFor="appt-location" className="field-label">
          Location / branch
        </label>
        <input
          id="appt-location"
          name="location"
          maxLength={160}
          placeholder="e.g. Halo Wellness, Level 2"
          className="field-input mt-1.5 text-sm"
        />
      </div>

      <button type="submit" className="btn-primary w-full sm:w-auto" disabled={pending}>
        {pending
          ? "Saving…"
          : appointmentId
            ? "Move appointment"
            : "Book appointment"}
      </button>
    </form>
  );
}
