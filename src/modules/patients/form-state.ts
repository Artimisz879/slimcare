export interface PatientFormState {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
  patientId?: string;
}

export const initialPatientFormState: PatientFormState = { status: "idle" };
