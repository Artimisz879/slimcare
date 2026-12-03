import { describe, expect, it } from "vitest";
import {
  amendConsultationActionSchema,
  consultationContentSchema,
  createConsultationSchema,
} from "@/modules/consultations/schemas";

const validContent = {
  consultationDate: "2026-12-04",
  clinicalNotes: "Consultation notes",
  observations: [
    {
      observationType: "SYMPTOM",
      description: "Reports fatigue",
      severity: "MILD",
    },
  ],
  assessment: "Documented assessment",
  plan: "Documented plan",
  followUpRecommendation: "",
  followUpAt: "",
};

describe("consultation schemas", () => {
  it("accepts a complete consultation and normalises optional blanks", () => {
    const parsed = consultationContentSchema.parse(validContent);
    expect(parsed.consultationDate).toBe("2026-12-04");
    expect(parsed.observations).toHaveLength(1);
    expect(parsed.followUpRecommendation).toBeUndefined();
    expect(parsed.followUpAt).toBeUndefined();
  });

  it("requires notes, assessment and plan", () => {
    const result = consultationContentSchema.safeParse({
      ...validContent,
      clinicalNotes: "  ",
      assessment: "",
      plan: "",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path.join("."));
      expect(paths).toEqual(
        expect.arrayContaining(["clinicalNotes", "assessment", "plan"]),
      );
    }
  });

  it("rejects invalid dates and more than 50 observations", () => {
    const invalidDate = consultationContentSchema.safeParse({
      ...validContent,
      followUpAt: "2026-02-30",
    });
    expect(invalidDate.success).toBe(false);

    const tooMany = consultationContentSchema.safeParse({
      ...validContent,
      observations: Array.from({ length: 51 }, () => ({
        observationType: "OTHER",
        description: "Observation",
      })),
    });
    expect(tooMany.success).toBe(false);
  });

  it("requires a valid patient id and a meaningful amendment reason", () => {
    expect(
      createConsultationSchema.safeParse({
        ...validContent,
        patientId: "not-a-uuid",
      }).success,
    ).toBe(false);

    expect(
      createConsultationSchema.safeParse({
        ...validContent,
        patientId: "6f3e4c3a-3f2c-4f1e-9b4a-3a3a3a3a3a3a",
      }).success,
    ).toBe(true);

    const amendment = amendConsultationActionSchema.safeParse({
      clinicSlug: "test-clinic",
      consultationId: "6f3e4c3a-3f2c-4f1e-9b4a-3a3a3a3a3a3a",
      amendmentReason: "no",
      clinicalNotes: "Notes",
      observations: [],
      assessment: "Assessment",
      plan: "Plan",
    });
    expect(amendment.success).toBe(false);
  });
});
