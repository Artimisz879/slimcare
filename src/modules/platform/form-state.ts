export interface PlatformActionState {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
  link?: {
    registrationUrl: string;
    qrDataUrl: string;
    expiresAtLabel: string;
    clinicName: string;
  };
}

export const initialPlatformActionState: PlatformActionState = {
  status: "idle",
};
