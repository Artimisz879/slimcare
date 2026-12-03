export interface ProgressFormState {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
  measurementId?: string;
}

export const initialProgressFormState: ProgressFormState = { status: "idle" };
