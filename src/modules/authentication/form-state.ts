export interface AuthFormState {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
  requiresMfa?: boolean;
}

export const initialAuthFormState: AuthFormState = { status: "idle" };

export interface MfaEnrollFormState extends AuthFormState {
  secret?: string;
  otpauthUri?: string;
}

export const initialMfaEnrollFormState: MfaEnrollFormState = {
  status: "idle",
};

export type ChangePasswordFormState = AuthFormState;

export const initialChangePasswordFormState: ChangePasswordFormState = {
  status: "idle",
};
