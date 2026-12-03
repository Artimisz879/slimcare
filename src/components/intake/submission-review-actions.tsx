"use client";

import { useActionState } from "react";
import {
  resolveDuplicateAction,
  setSubmissionStatusAction,
} from "@/modules/intake/actions";
import { initialIntakeReviewState } from "@/modules/intake/form-state";

function Feedback({
  status,
  message,
}: {
  status: "idle" | "error" | "success";
  message?: string;
}) {
  if (status === "idle" || !message) {
    return null;
  }
  return (
    <div
      role={status === "error" ? "alert" : "status"}
      className={`mt-4 rounded-lg border px-3.5 py-3 text-sm ${
        status === "error"
          ? "border-rose-200 bg-rose-50 text-rose-700"
          : "border-emerald-200 bg-emerald-50 text-emerald-700"
      }`}
    >
      {message}
    </div>
  );
}

export function SubmissionReviewActions({
  clinicSlug,
  submissionId,
  duplicateReviewRequired,
  duplicateMatchType,
  canReview,
}: {
  clinicSlug: string;
  submissionId: string;
  duplicateReviewRequired: boolean;
  duplicateMatchType: string | null;
  canReview: boolean;
}) {
  const [statusState, statusAction, statusPending] = useActionState(
    setSubmissionStatusAction,
    initialIntakeReviewState,
  );
  const [duplicateState, duplicateAction, duplicatePending] = useActionState(
    resolveDuplicateAction,
    initialIntakeReviewState,
  );

  if (!canReview) {
    return (
      <section className="card mt-6 p-6">
        <h2 className="text-sm font-semibold text-slate-900">Review actions</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          Your role can read this submission but cannot change its review status
          or resolve duplicate flags. A clinic administrator can perform these
          actions.
        </p>
      </section>
    );
  }

  const hardBlock = duplicateMatchType === "id_exact";

  return (
    <>
      <section className="card mt-6 p-6">
        <h2 className="text-sm font-semibold text-slate-900">Review status</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          A review status records staff progress. It is not a medical approval,
          diagnosis or treatment decision.
        </p>
        <Feedback status={statusState.status} message={statusState.message} />
        <form action={statusAction} className="mt-4 flex flex-wrap gap-2">
          <input type="hidden" name="clinicSlug" value={clinicSlug} />
          <input type="hidden" name="submissionId" value={submissionId} />
          <button
            type="submit"
            name="status"
            value="UNDER_REVIEW"
            className="btn-secondary !w-auto"
            disabled={statusPending}
          >
            Mark under review
          </button>
          <button
            type="submit"
            name="status"
            value="REVIEWED"
            className="btn-primary !w-auto"
            disabled={statusPending}
          >
            Mark reviewed
          </button>
          <button
            type="submit"
            name="status"
            value="REQUIRES_INFO"
            className="btn-secondary !w-auto"
            disabled={statusPending}
          >
            Requires additional info
          </button>
        </form>
      </section>

      {duplicateReviewRequired ? (
        <section className="card mt-6 border-amber-200 p-6">
          <h2 className="text-sm font-semibold text-slate-900">
            Duplicate review required
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            This submission matched an existing patient record. Nothing has been
            merged automatically. Choose whether the submission belongs to the
            existing patient or should become a new patient record.
          </p>
          {hardBlock ? (
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-900">
              The identification number is already registered to another patient.
              A second patient with the same identifier cannot be created; link
              this submission instead.
            </p>
          ) : null}
          <Feedback
            status={duplicateState.status}
            message={duplicateState.message}
          />
          <form action={duplicateAction} className="mt-4 flex flex-wrap gap-2">
            <input type="hidden" name="clinicSlug" value={clinicSlug} />
            <input type="hidden" name="submissionId" value={submissionId} />
            <button
              type="submit"
              name="decision"
              value="link_existing"
              className="btn-primary !w-auto"
              disabled={duplicatePending}
            >
              Link to existing patient
            </button>
            {!hardBlock ? (
              <button
                type="submit"
                name="decision"
                value="create_new"
                className="btn-secondary !w-auto"
                disabled={duplicatePending}
              >
                Create new patient record
              </button>
            ) : null}
          </form>
        </section>
      ) : null}
    </>
  );
}
