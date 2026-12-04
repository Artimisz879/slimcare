export interface AppointmentFormState {
  status: "idle" | "error" | "success";
  message: string;
}

export const initialAppointmentFormState: AppointmentFormState = {
  status: "idle",
  message: "",
};
