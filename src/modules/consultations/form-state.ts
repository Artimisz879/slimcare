export interface ConsultationFormState {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
  consultationId?: string;
  patientId?: string;
}

export const initialConsultationFormState: ConsultationFormState = {
  status: "idle",
};
