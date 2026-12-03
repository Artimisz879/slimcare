export interface PortalFormState {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
}

export const initialPortalFormState: PortalFormState = { status: "idle" };
