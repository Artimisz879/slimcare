"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  amendConsultationAction,
  createConsultationAction,
} from "@/modules/consultations/actions";
import { initialConsultationFormState } from "@/modules/consultations/form-state";

const OBSERVATION_TYPE_OPTIONS = [
  { value: "SYMPTOM", label: "Symptom" },
  { value: "SIDE_EFFECT", label: "Side effect" },
  { value: "VITAL_SIGN", label: "Vital sign" },
  { value: "EXAM_FINDING", label: "Examination finding" },
  { value: "OTHER", label: "Other" },
] as const;

const SEVERITY_OPTIONS = [
  { value: "", label: "Not set" },
  { value: "MILD", label: "Mild" },
  { value: "MODERATE", label: "Moderate" },
  { value: "SEVERE", label: "Severe" },
] as const;

export interface ConsultationFormObservation {
  observationType: string;
  description: string;
  severity: string;
}

export interface ConsultationFormDefaults {
  consultationDate: string;
  clinicalNotes: string;
  observations: ConsultationFormObservation[];
  assessment: string;
  plan: string;
  followUpRecommendation: string;
  followUpAt: string;
}

const EMPTY_DEFAULTS: ConsultationFormDefaults = {
  consultationDate: "",
  clinicalNotes: "",
  observations: [],
  assessment: "",
  plan: "",
  followUpRecommendation: "",
  followUpAt: "",
};

function Feedback({
  status,
  message,
  clinicSlug,
  consultationId,
}: {
  status: "idle" | "error" | "success";
  message?: string;
  clinicSlug: string;
  consultationId?: string;
}) {
  if (status === "idle" || !message) {
    return null;
  }
  return (
    <div
      role={status === "error" ? "alert" : "status"}
      className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
        status === "error"
          ? "border-rose-200 bg-rose-50 text-rose-700"
          : "border-emerald-200 bg-emerald-50 text-emerald-700"
      }`}
    >
      <p>{message}</p>
      {status === "success" && consultationId ? (
        <Link
          href={`/c/${clinicSlug}/consultations?view=${consultationId}`}
          className="mt-1 inline-block font-semibold underline"
        >
          Open the saved consultation
        </Link>
      ) : null}
    </div>
  );
}

export function ConsultationForm({
  clinicSlug,
  patientId,
  mode = "create",
  consultationId,
  defaults,
}: {
  clinicSlug: string;
  patientId: string;
  mode?: "create" | "amend";
  consultationId?: string;
  defaults?: Partial<ConsultationFormDefaults>;
}) {
  const initial = { ...EMPTY_DEFAULTS, ...defaults };
  const [observations, setObservations] = useState<ConsultationFormObservation[]>(
    initial.observations.length > 0
      ? initial.observations
      : [{ observationType: "SYMPTOM", description: "", severity: "" }],
  );
  const action =
    mode === "amend" ? amendConsultationAction : createConsultationAction;
  const [state, formAction, pending] = useActionState(
    action,
    initialConsultationFormState,
  );
  const errors = state.fieldErrors ?? {};

  function updateObservation(
    index: number,
    patch: Partial<ConsultationFormObservation>,
  ) {
    setObservations((current) =>
      current.map((observation, position) =>
        position === index ? { ...observation, ...patch } : observation,
      ),
    );
  }

  function addObservation() {
    setObservations((current) => [
      ...current,
      { observationType: "SYMPTOM", description: "", severity: "" },
    ]);
  }

  function removeObservation(index: number) {
    setObservations((current) =>
      current.length === 1
        ? [{ observationType: "SYMPTOM", description: "", severity: "" }]
        : current.filter((_, position) => position !== index),
    );
  }

  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <input type="hidden" name="clinicSlug" value={clinicSlug} />
      <input type="hidden" name="patientId" value={patientId} />
      {mode === "amend" && consultationId ? (
        <input type="hidden" name="consultationId" value={consultationId} />
      ) : null}

      {mode === "amend" ? (
        <div>
          <label htmlFor="consultation-amendmentReason" className="field-label">
            Reason for amendment
          </label>
          <textarea
            id="consultation-amendmentReason"
            name="amendmentReason"
            rows={2}
            required
            maxLength={1000}
            className="field-input"
            placeholder="Describe what is being corrected and why."
            aria-invalid={Boolean(errors.amendmentReason)}
          />
          {errors.amendmentReason ? (
            <p className="field-error">{errors.amendmentReason}</p>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="consultation-date" className="field-label">
              Consultation date
            </label>
            <input
              id="consultation-date"
              type="date"
              name="consultationDate"
              defaultValue={initial.consultationDate}
              className="field-input"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Leave blank to use the current date and time.
            </p>
            {errors.consultationDate ? (
              <p className="field-error">{errors.consultationDate}</p>
            ) : null}
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-[11px] leading-5 text-slate-500 sm:mt-7">
            Saving finalises the record immediately. Later corrections create a
            new revision; the original stays unchanged.
          </div>
        </div>
      )}

      <div>
        <label htmlFor="consultation-notes" className="field-label">
          Clinical notes
        </label>
        <textarea
          id="consultation-notes"
          name="clinicalNotes"
          rows={6}
          required
          maxLength={20_000}
          defaultValue={initial.clinicalNotes}
          className="field-input"
          aria-invalid={Boolean(errors.clinicalNotes)}
        />
        {errors.clinicalNotes ? (
          <p className="field-error">{errors.clinicalNotes}</p>
        ) : null}
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="field-label">Observations</p>
          <button
            type="button"
            onClick={addObservation}
            className="text-xs font-semibold text-brand-700 hover:text-brand-800"
          >
            Add observation
          </button>
        </div>
        <p className="mt-1 text-[11px] text-slate-500">
          Record relevant observations only. Free-text descriptions stay attached
          to this revision.
        </p>
        <div className="mt-3 space-y-2">
          {observations.map((observation, index) => (
            <div
              key={index}
              className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50/40 p-3 sm:grid-cols-[9rem_1fr_8rem_auto]"
            >
              <select
                name="observationType"
                value={observation.observationType}
                onChange={(event) =>
                  updateObservation(index, {
                    observationType: event.target.value,
                  })
                }
                className="field-input !mt-0"
                aria-label={`Observation ${index + 1} type`}
              >
                {OBSERVATION_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                name="observationDescription"
                value={observation.description}
                onChange={(event) =>
                  updateObservation(index, { description: event.target.value })
                }
                maxLength={500}
                className="field-input !mt-0"
                placeholder="Observation"
                aria-label={`Observation ${index + 1} description`}
              />
              <select
                name="observationSeverity"
                value={observation.severity}
                onChange={(event) =>
                  updateObservation(index, { severity: event.target.value })
                }
                className="field-input !mt-0"
                aria-label={`Observation ${index + 1} severity`}
              >
                {SEVERITY_OPTIONS.map((option) => (
                  <option key={option.value || "none"} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => removeObservation(index)}
                className="self-center text-xs font-semibold text-rose-600 hover:text-rose-700"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
        {errors.observations ? (
          <p className="field-error">{errors.observations}</p>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <label htmlFor="consultation-assessment" className="field-label">
            Assessment
          </label>
          <textarea
            id="consultation-assessment"
            name="assessment"
            rows={5}
            required
            maxLength={20_000}
            defaultValue={initial.assessment}
            className="field-input"
            aria-invalid={Boolean(errors.assessment)}
          />
          {errors.assessment ? (
            <p className="field-error">{errors.assessment}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="consultation-plan" className="field-label">
            Plan
          </label>
          <textarea
            id="consultation-plan"
            name="plan"
            rows={5}
            required
            maxLength={20_000}
            defaultValue={initial.plan}
            className="field-input"
            aria-invalid={Boolean(errors.plan)}
          />
          {errors.plan ? <p className="field-error">{errors.plan}</p> : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
        <div>
          <label
            htmlFor="consultation-followUpRecommendation"
            className="field-label"
          >
            Follow-up recommendation{" "}
            <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <textarea
            id="consultation-followUpRecommendation"
            name="followUpRecommendation"
            rows={3}
            maxLength={2000}
            defaultValue={initial.followUpRecommendation}
            className="field-input"
          />
          {errors.followUpRecommendation ? (
            <p className="field-error">{errors.followUpRecommendation}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="consultation-followUpAt" className="field-label">
            Follow-up date{" "}
            <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="consultation-followUpAt"
            type="date"
            name="followUpAt"
            defaultValue={initial.followUpAt}
            className="field-input"
          />
          {errors.followUpAt ? (
            <p className="field-error">{errors.followUpAt}</p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-primary !w-auto" disabled={pending}>
          {pending
            ? "Saving…"
            : mode === "amend"
              ? "Save amendment revision"
              : "Save consultation"}
        </button>
        <p className="text-[11px] text-slate-500">
          This is a documentation tool. It does not generate diagnosis or
          treatment advice.
        </p>
      </div>

      <Feedback
        status={state.status}
        message={state.message}
        clinicSlug={clinicSlug}
        consultationId={state.consultationId}
      />
    </form>
  );
}
