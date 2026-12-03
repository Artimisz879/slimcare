import { z } from "zod";
import { FormSubmissionStatus } from "@/generated/prisma/enums";

export const publicSubmissionPayloadSchema = z.object({
  answers: z
    .array(
      z.object({
        fieldId: z.string().trim().min(1).max(64),
        value: z.unknown(),
      }),
    )
    .max(200),
});

export const setSubmissionStatusSchema = z.object({
  clinicSlug: z.string().trim().min(1).max(80),
  submissionId: z.string().uuid("Invalid submission."),
  status: z.enum([
    FormSubmissionStatus.UNDER_REVIEW,
    FormSubmissionStatus.REVIEWED,
    FormSubmissionStatus.REQUIRES_INFO,
  ]),
});

export const duplicateDecisionSchema = z.object({
  clinicSlug: z.string().trim().min(1).max(80),
  submissionId: z.string().uuid("Invalid submission."),
  decision: z.enum(["link_existing", "create_new"]),
});

export type PublicSubmissionPayload = z.infer<typeof publicSubmissionPayloadSchema>;
export type SetSubmissionStatusInput = z.infer<typeof setSubmissionStatusSchema>;
export type DuplicateDecisionInput = z.infer<typeof duplicateDecisionSchema>;
