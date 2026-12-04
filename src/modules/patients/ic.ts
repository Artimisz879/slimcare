/**
 * Malaysian identity-card helpers.
 *
 * Format: YYMMDD-PB-###G (12 digits, optional dashes). The checksum digit is not
 * validated on purpose — clinics record what the card shows, and rejecting a real
 * card because of a typo'd check digit would block a registration. What we *do*
 * enforce is the shape and a real calendar date, which is what catches mistyped
 * ICs in practice.
 */

export function normalizeIcNumber(value: string): string {
  return value.replace(/[\s-]/g, "");
}

export function formatIcNumber(value: string): string {
  const digits = normalizeIcNumber(value);
  if (digits.length !== 12) return value;
  return `${digits.slice(0, 6)}-${digits.slice(6, 8)}-${digits.slice(8)}`;
}

/** Only the last 4 digits, for UI/receipts where the full number is not needed. */
export function maskIcNumber(value: string | null | undefined): string {
  if (!value) return "—";
  const digits = normalizeIcNumber(value);
  if (digits.length < 4) return "••••";
  return `••••••-••-${digits.slice(-4)}`;
}

export interface IcValidation {
  ok: boolean;
  error?: string;
  normalized?: string;
}

export function validateMalaysianIc(value: string): IcValidation {
  const digits = normalizeIcNumber(value ?? "");
  if (!digits) return { ok: false, error: "Enter the IC number." };
  if (!/^\d{12}$/.test(digits)) {
    return { ok: false, error: "Use 12 digits, e.g. 920725-14-6632." };
  }

  const year = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const day = Number(digits.slice(4, 6));
  if (month < 1 || month > 12) {
    return { ok: false, error: "The birth date inside the IC is not valid." };
  }
  // Two-digit year: assume 1900s for 00-29 and 2000s for 30-99 is wrong for
  // children, so accept either leap interpretation by checking both windows.
  const plausible = [1900 + year, 2000 + year].some((fullYear) => {
    const date = new Date(Date.UTC(fullYear, month - 1, day));
    return (
      date.getUTCFullYear() === fullYear &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  });
  if (!plausible) {
    return { ok: false, error: "The birth date inside the IC is not valid." };
  }

  const state = Number(digits.slice(6, 8));
  if (state < 1 || state > 99) {
    return { ok: false, error: "The IC state code is not valid." };
  }

  return { ok: true, normalized: digits };
}
