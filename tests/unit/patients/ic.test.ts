import { describe, expect, it } from "vitest";
import {
  formatIcNumber,
  maskIcNumber,
  normalizeIcNumber,
  validateMalaysianIc,
} from "@/modules/patients/ic";

describe("Malaysian IC validation", () => {
  it("accepts a well-formed IC with and without dashes", () => {
    expect(validateMalaysianIc("920725-14-6632").ok).toBe(true);
    expect(validateMalaysianIc("920725146632").ok).toBe(true);
    expect(validateMalaysianIc("920725 14 6632").ok).toBe(true);
  });

  it("rejects the wrong number of digits", () => {
    expect(validateMalaysianIc("92072514663").ok).toBe(false);
    expect(validateMalaysianIc("9207251466321").ok).toBe(false);
    expect(validateMalaysianIc("").ok).toBe(false);
    expect(validateMalaysianIc("abcdefghijkl").ok).toBe(false);
  });

  it("rejects an impossible birth date inside the IC", () => {
    expect(validateMalaysianIc("920230-14-6632").ok).toBe(false); // 30 Feb
    expect(validateMalaysianIc("921325-14-6632").ok).toBe(false); // month 13
    expect(validateMalaysianIc("920031-14-6632").ok).toBe(false); // day 31 in April
  });

  it("accepts leap days", () => {
    expect(validateMalaysianIc("960229-14-6632").ok).toBe(true);
    expect(validateMalaysianIc("990229-14-6632").ok).toBe(false);
  });

  it("returns the normalised digits", () => {
    expect(normalizeIcNumber("920725-14-6632")).toBe("920725146632");
    expect(validateMalaysianIc("920725-14-6632").normalized).toBe("920725146632");
  });

  it("formats and masks without leaking the full number", () => {
    expect(formatIcNumber("920725146632")).toBe("920725-14-6632");
    expect(maskIcNumber("920725-14-6632")).toBe("••••••-••-6632");
    expect(maskIcNumber(null)).toBe("—");
  });
});
