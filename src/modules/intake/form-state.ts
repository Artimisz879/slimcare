export interface PublicSubmissionState {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
  submissionId?: string;
  patientCode?: string | null;
  duplicateReviewRequired?: boolean;
  clinicName?: string;
}

export const initialPublicSubmissionState: PublicSubmissionState = {
  status: "idle",
};

export interface IntakeReviewState {
  status: "idle" | "error" | "success";
  message?: string;
}

export const initialIntakeReviewState: IntakeReviewState = {
  status: "idle",
};

export interface FormBuilderActionState {
  status: "idle" | "error" | "success";
  message?: string;
  issues?: string[];
  versionNo?: number;
}

export const initialFormBuilderActionState: FormBuilderActionState = {
  status: "idle",
};
