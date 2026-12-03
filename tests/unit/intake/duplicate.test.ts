import { describe, expect, it } from "vitest";
import {
  normalizeIdNumber,
  normalizeName,
  normalizePhoneMY,
  pickDuplicateMatch,
  type DuplicateCandidate,
} from "@/modules/intake/duplicate";

function candidate(overrides: Partial<DuplicateCandidate> = {}): DuplicateCandidate {
  return {
    id: "patient-1",
    patientCode: "SC-000001",
    fullName: "Siti Aminah",
    idNumberNormalized: "900101145678",
    phoneNormalized: "0123456789",
    normalizedName: "siti aminah",
    dateOfBirth: new Date("1990-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

describe("normalisation", () => {
  it("normalises MyKid/NRIC separators and casing", () => {
    expect(normalizeIdNumber(" 900101-14-5678 ")).toBe("900101145678");
    expect(normalizeIdNumber("a123 456")).toBe("A123456");
    expect(normalizeIdNumber("")).toBeNull();
  });

  it("normalises Malaysian phone variants to the local 0-prefixed form", () => {
    expect(normalizePhoneMY("+60 12-345 6789")).toBe("0123456789");
    expect(normalizePhoneMY("012 345 6789")).toBe("0123456789");
    expect(normalizePhoneMY("123456789")).toBe("0123456789");
    expect(normalizePhoneMY("")).toBeNull();
  });

  it("collapses name whitespace and case", () => {
    expect(normalizeName("  Siti   AMINAH ")).toBe("siti aminah");
  });
});

describe("pickDuplicateMatch", () => {
  it("treats an exact identification number as a hard duplicate", () => {
    const match = pickDuplicateMatch(
      { idNumberNormalized: "900101145678" },
      [candidate()],
    );
    expect(match?.matchType).toBe("id_exact");
    expect(match?.hardBlock).toBe(true);
    expect(match?.candidate.patientCode).toBe("SC-000001");
  });

  it("treats an exact phone match as a soft duplicate", () => {
    const match = pickDuplicateMatch(
      { phoneNormalized: "0123456789" },
      [candidate({ idNumberNormalized: "999" })],
    );
    expect(match?.matchType).toBe("phone_exact");
    expect(match?.hardBlock).toBe(false);
  });

  it("matches normalised name plus date of birth as a soft duplicate", () => {
    const match = pickDuplicateMatch(
      {
        normalizedName: "SITI   aminah",
        dateOfBirth: new Date("1990-01-01T00:00:00.000Z"),
      },
      [candidate({ idNumberNormalized: "999", phoneNormalized: "0199999999" })],
    );
    expect(match?.matchType).toBe("name_dob");
    expect(match?.hardBlock).toBe(false);
  });

  it("prefers identifier over phone and phone over name+DOB", () => {
    const match = pickDuplicateMatch(
      {
        idNumberNormalized: "900101145678",
        phoneNormalized: "0123456789",
        normalizedName: "siti aminah",
        dateOfBirth: new Date("1990-01-01T00:00:00.000Z"),
      },
      [
        candidate({ id: "phone-first", idNumberNormalized: "999" }),
        candidate({ id: "id-second" }),
      ],
    );
    // The first candidate has the matching phone, but an exact ID anywhere in
    // the candidate set must win.
    expect(match?.candidate.id).toBe("id-second");
    expect(match?.matchType).toBe("id_exact");
  });

  it("returns null when nothing matches", () => {
    expect(
      pickDuplicateMatch(
        {
          idNumberNormalized: "111",
          phoneNormalized: "0111111111",
          normalizedName: "someone else",
          dateOfBirth: new Date("1980-02-02T00:00:00.000Z"),
        },
        [candidate()],
      ),
    ).toBeNull();
  });
});
