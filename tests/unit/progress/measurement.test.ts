import { describe, expect, it } from "vitest";
import {
  computeBmi,
  displayBmi,
  normaliseMeasurement,
  toCentimetres,
  toKilograms,
} from "@/modules/progress/measurement";
import { measurementSchema } from "@/modules/progress/schemas";

describe("BMI and unit conversion", () => {
  it("calculates BMI as kg/m² on the server", () => {
    expect(computeBmi(70, 175)).toBe(22.86);
    expect(computeBmi(90, 160)).toBe(35.16);
    expect(computeBmi(null, 170)).toBeNull();
    expect(computeBmi(70, null)).toBeNull();
  });

  it("converts pounds and metres before calculating BMI", () => {
    const pounds = toKilograms(154.32, "lb");
    expect(pounds).toBeCloseTo(70, 1);
    expect(toCentimetres(1.75, "m")).toBe(175);
    expect(computeBmi(pounds, 175)).toBe(22.86);
  });

  it("recomputes a display BMI from recorded weight and height", () => {
    expect(displayBmi({ weightKg: 80, heightCm: 200, bmi: 1 })).toBe(20);
    expect(displayBmi({ weightKg: null, heightCm: null, bmi: 24.5 })).toBe(24.5);
  });
});

describe("measurement plausibility rules", () => {
  const base = { measuredAt: "2026-01-15" };

  it("rejects nonsense weight, height and blood pressure ranges", () => {
    const cases = [
      { ...base, weight: 19 },
      { ...base, weight: 401 },
      { ...base, height: 49 },
      { ...base, height: 251 },
      { ...base, systolic: 49, diastolic: 30 },
      { ...base, systolic: 261, diastolic: 80 },
      { ...base, systolic: 120, diastolic: 29 },
      { ...base, systolic: 120, diastolic: 161 },
    ];
    for (const input of cases) {
      const result = normaliseMeasurement(input);
      expect(result.ok).toBe(false);
    }
  });

  it("rejects an unpaired or reversed blood pressure and empty measurements", () => {
    expect(normaliseMeasurement({ ...base, systolic: 120 }).ok).toBe(false);
    expect(normaliseMeasurement({ ...base, diastolic: 80 }).ok).toBe(false);
    expect(
      normaliseMeasurement({ ...base, systolic: 80, diastolic: 120 }).ok,
    ).toBe(false);
    expect(normaliseMeasurement(base).ok).toBe(false);
  });

  it("accepts a complete plausible visit and stores derived BMI", () => {
    const result = normaliseMeasurement({
      measuredAt: "2026-01-15",
      weight: 70,
      height: 175,
      waistCm: 84,
      systolic: 120,
      diastolic: 80,
      note: "Morning visit",
    });
    expect(result.ok).toBe(true);
    expect(result.value).toMatchObject({
      weightKg: 70,
      heightCm: 175,
      waistCm: 84,
      systolic: 120,
      diastolic: 80,
      bmi: 22.86,
      note: "Morning visit",
    });
  });

  it("accepts blood pressure alone and a future date is rejected", () => {
    expect(
      normaliseMeasurement({ ...base, systolic: 118, diastolic: 76 }).ok,
    ).toBe(true);
    const future = new Date();
    future.setUTCFullYear(future.getUTCFullYear() + 1);
    expect(
      normaliseMeasurement({
        measuredAt: future.toISOString().slice(0, 10),
        weight: 70,
      }).ok,
    ).toBe(false);
  });
});

describe("measurement schema", () => {
  it("coerces numeric form strings and defaults units", () => {
    const parsed = measurementSchema.safeParse({
      measuredAt: "2026-01-15",
      weight: "70.5",
      height: "175",
      systolic: "120",
      diastolic: "80",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.weight).toBe(70.5);
      expect(parsed.data.weightUnit).toBe("kg");
      expect(parsed.data.heightUnit).toBe("cm");
    }
  });

  it("rejects text in numeric fields and invalid ranges", () => {
    expect(
      measurementSchema.safeParse({
        measuredAt: "2026-01-15",
        weight: "seventy",
      }).success,
    ).toBe(false);
    expect(
      measurementSchema.safeParse({
        measuredAt: "2026-01-15",
        weight: "500",
        height: "175",
      }).success,
    ).toBe(false);
  });
});
