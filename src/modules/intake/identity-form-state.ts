/**
 * Plain module on purpose: a `"use server"` file compiles every export into a
 * server reference, so an initial *state object* exported from there arrives in
 * the browser as an async proxy and `state.fieldErrors` reads `undefined`.
 * Keep this out of identity-actions.ts.
 */
export interface IdentityFormState {
  status: "idle" | "error";
  message: string;
  fieldErrors: Record<string, string>;
}

export const initialIdentityFormState: IdentityFormState = {
  status: "idle",
  message: "",
  fieldErrors: {},
};
