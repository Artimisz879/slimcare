/**
 * Duplicate detection primitives (ARCHITECTURE §7.5, REQUIREMENTS Module 03).
 *
 * Exact identification-number matches are a hard duplicate: a second patient
 * with the same identifier may not be created. Phone and name+date-of-birth
 * matches are soft: the submission is still stored and linked to the candidate,
 * but staff must decide whether it belongs to that patient. Nothing is ever
 * merged automatically.
 */

export type DuplicateMatchType = "id_exact" | "phone_exact" | "name_dob";

export interface DuplicateInput {
  idNumberNormalized?: string | null;
  phoneNormalized?: string | null;
  normalizedName?: string | null;
  dateOfBirth?: Date | null;
}

export interface DuplicateCandidate {
  id: string;
  patientCode: string;
  fullName: string;
  idNumberNormalized: string | null;
  phoneNormalized: string | null;
  normalizedName: string;
  dateOfBirth: Date | null;
}

export interface DuplicateMatch {
  matchType: DuplicateMatchType;
  hardBlock: boolean;
  candidate: DuplicateCandidate;
}

export function normalizeIdNumber(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const normalized = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return normalized || null;
}

/**
 * Malaysia-first phone normalisation. Local numbers are compared in the
 * 0-prefixed form; +60 is converted to 0 so "012-345 6789" and "+60 12 345
 * 6789" match. Other country codes are kept as digits.
 */
export function normalizePhoneMY(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  let digits = value.replace(/\D/g, "");
  if (!digits) {
    return null;
  }
  if (digits.startsWith("60") && digits.length >= 10) {
    digits = `0${digits.slice(2)}`;
  } else if (digits.startsWith("1") && digits.length >= 9) {
    digits = `0${digits}`;
  }
  return digits;
}

export function normalizeName(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function normalizeDateOnly(value: Date | null | undefined): string | null {
  if (!value || Number.isNaN(value.getTime())) {
    return null;
  }
  return value.toISOString().slice(0, 10);
}

function idMatches(input: DuplicateInput, candidate: DuplicateCandidate): boolean {
  return Boolean(
    input.idNumberNormalized &&
      candidate.idNumberNormalized &&
      input.idNumberNormalized === candidate.idNumberNormalized,
  );
}

function phoneMatches(input: DuplicateInput, candidate: DuplicateCandidate): boolean {
  return Boolean(
    input.phoneNormalized &&
      candidate.phoneNormalized &&
      input.phoneNormalized === candidate.phoneNormalized,
  );
}

function nameDobMatches(input: DuplicateInput, candidate: DuplicateCandidate): boolean {
  const inputName = normalizeName(input.normalizedName);
  const candidateDob = normalizeDateOnly(candidate.dateOfBirth);
  const inputDob = normalizeDateOnly(input.dateOfBirth);
  return Boolean(
    inputName &&
      candidate.normalizedName &&
      inputName === candidate.normalizedName &&
      inputDob &&
      candidateDob &&
      inputDob === candidateDob,
  );
}

/**
 * Picks the strongest duplicate signal from the clinic-scoped candidates. The
 * precedence is deliberate: identifier > phone > name+DOB.
 */
export function pickDuplicateMatch(
  input: DuplicateInput,
  candidates: readonly DuplicateCandidate[],
): DuplicateMatch | null {
  for (const candidate of candidates) {
    if (idMatches(input, candidate)) {
      return { matchType: "id_exact", hardBlock: true, candidate };
    }
  }
  for (const candidate of candidates) {
    if (phoneMatches(input, candidate)) {
      return { matchType: "phone_exact", hardBlock: false, candidate };
    }
  }
  for (const candidate of candidates) {
    if (nameDobMatches(input, candidate)) {
      return { matchType: "name_dob", hardBlock: false, candidate };
    }
  }
  return null;
}

export const DUPLICATE_MATCH_LABELS: Record<DuplicateMatchType, string> = {
  id_exact: "Exact identification number match",
  phone_exact: "Phone number match",
  name_dob: "Name and date of birth match",
};
