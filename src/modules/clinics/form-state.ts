export interface ClinicFormState {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
}

export const initialClinicFormState: ClinicFormState = { status: "idle" };

export interface RegistrationLinkState extends ClinicFormState {
  link?: {
    registrationUrl: string;
    qrDataUrl: string;
    expiresAtLabel: string;
  };
}

export const initialRegistrationLinkState: RegistrationLinkState = {
  status: "idle",
};
