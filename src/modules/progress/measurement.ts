/**
 * Pure measurement helpers for progress monitoring.
 *
 * Everything here is unit-aware and side-effect free so the same rules can be
 * exercised without a database. BMI is a display/derived value only: the
 * platform never turns a BMI into a diagnosis, alert or treatment decision
 * (REQUIREMENTS §10).
 */

export const WEIGHT_UNITS = ["kg", "lb"] as const;
export type WeightUnit = (typeof WEIGHT_UNITS)[number];

export const HEIGHT_UNITS = ["cm", "m"] as const;
export type HeightUnit = (typeof HEIGHT_UNITS)[number];

export const MEASUREMENT_RANGES = Object.freeze({
  weightKg: { min: 20, max: 400 },
  heightCm: { min: 50, max: 250 },
  waistCm: { min: 30, max: 300 },
  systolic: { min: 50, max: 260 },
  diastolic: { min: 30, max: 160 },
  bmi: { min: 5, max: 200 },
});

const LB_TO_KG = 0.45359237;

export function toKilograms(value: number, unit: WeightUnit): number {
  return unit === "lb" ? value * LB_TO_KG : value;
}

export function toCentimetres(value: number, unit: HeightUnit): number {
  return unit === "m" ? value * 100 : value;
}

export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Server-side BMI = kg / m². Returns null unless both values are present and
 * the height is a sane positive number; the caller validates ranges first.
 */
export function computeBmi(
  weightKg: number | null | undefined,
  heightCm: number | null | undefined,
): number | null {
  if (
    weightKg === null ||
    weightKg === undefined ||
    heightCm === null ||
    heightCm === undefined ||
    !Number.isFinite(weightKg) ||
    !Number.isFinite(heightCm) ||
    weightKg <= 0 ||
    heightCm <= 0
  ) {
    return null;
  }
  const heightM = heightCm / 100;
  return roundTo(weightKg / (heightM * heightM), 2);
}

/**
 * Display-only BMI recompute. The stored value is authoritative for reports;
 * this helper lets the UI recalculate from the recorded weight/height so a
 * display never silently relies on a stale derived column.
 */
export function displayBmi(point: {
  weightKg: number | null;
  heightCm: number | null;
  bmi: number | null;
}): number | null {
  return computeBmi(point.weightKg, point.heightCm) ?? point.bmi;
}

export function withinRange(
  value: number,
  range: { min: number; max: number },
): boolean {
  return Number.isFinite(value) && value >= range.min && value <= range.max;
}

export interface NormalisedMeasurement {
  measuredAt: Date;
  weightKg: number | null;
  heightCm: number | null;
  waistCm: number | null;
  systolic: number | null;
  diastolic: number | null;
  bmi: number | null;
  note: string | null;
}

export interface MeasurementFieldError {
  field: string;
  message: string;
}

export interface MeasurementConversionResult {
  ok: boolean;
  value: NormalisedMeasurement | null;
  fieldErrors: Record<string, string>;
}

export interface RawMeasurement {
  measuredAt: string;
  weight?: number | null;
  weightUnit?: WeightUnit;
  height?: number | null;
  heightUnit?: HeightUnit;
  waistCm?: number | null;
  systolic?: number | null;
  diastolic?: number | null;
  note?: string | null;
}

/**
 * Converts entered units to metric and applies the shared plausibility ranges.
 * The UI only offers kg/cm, but the server accepts lb/m too and normalises
 * before any range check, so unit mistakes cannot slip past validation.
 */
export function normaliseMeasurement(input: RawMeasurement): MeasurementConversionResult {
  const fieldErrors: Record<string, string> = {};
  const weightKg =
    input.weight === null || input.weight === undefined
      ? null
      : roundTo(toKilograms(input.weight, input.weightUnit ?? "kg"), 2);
  const heightCm =
    input.height === null || input.height === undefined
      ? null
      : roundTo(toCentimetres(input.height, input.heightUnit ?? "cm"), 2);
  const waistCm =
    input.waistCm === null || input.waistCm === undefined
      ? null
      : roundTo(input.waistCm, 2);
  const systolic = input.systolic ?? null;
  const diastolic = input.diastolic ?? null;

  if (weightKg !== null && !withinRange(weightKg, MEASUREMENT_RANGES.weightKg)) {
    fieldErrors.weight = `Weight must be between ${MEASUREMENT_RANGES.weightKg.min} and ${MEASUREMENT_RANGES.weightKg.max} kg.`;
  }
  if (heightCm !== null && !withinRange(heightCm, MEASUREMENT_RANGES.heightCm)) {
    fieldErrors.height = `Height must be between ${MEASUREMENT_RANGES.heightCm.min} and ${MEASUREMENT_RANGES.heightCm.max} cm.`;
  }
  if (waistCm !== null && !withinRange(waistCm, MEASUREMENT_RANGES.waistCm)) {
    fieldErrors.waistCm = `Waist must be between ${MEASUREMENT_RANGES.waistCm.min} and ${MEASUREMENT_RANGES.waistCm.max} cm.`;
  }
  if (
    systolic !== null &&
    !withinRange(systolic, MEASUREMENT_RANGES.systolic)
  ) {
    fieldErrors.systolic = `Systolic pressure must be between ${MEASUREMENT_RANGES.systolic.min} and ${MEASUREMENT_RANGES.systolic.max}.`;
  }
  if (
    diastolic !== null &&
    !withinRange(diastolic, MEASUREMENT_RANGES.diastolic)
  ) {
    fieldErrors.diastolic = `Diastolic pressure must be between ${MEASUREMENT_RANGES.diastolic.min} and ${MEASUREMENT_RANGES.diastolic.max}.`;
  }
  if ((systolic === null) !== (diastolic === null)) {
    fieldErrors.systolic = "Enter both systolic and diastolic pressure, or neither.";
    fieldErrors.diastolic = "Enter both systolic and diastolic pressure, or neither.";
  }
  if (systolic !== null && diastolic !== null && systolic <= diastolic) {
    fieldErrors.systolic = "Systolic pressure must be higher than diastolic pressure.";
    fieldErrors.diastolic = "Systolic pressure must be higher than diastolic pressure.";
  }
  const derivedBmi = computeBmi(weightKg, heightCm);
  if (
    derivedBmi !== null &&
    !withinRange(derivedBmi, MEASUREMENT_RANGES.bmi)
  ) {
    fieldErrors.height = "The weight and height combination is outside the supported range.";
  }
  if (
    weightKg === null &&
    heightCm === null &&
    waistCm === null &&
    systolic === null &&
    diastolic === null
  ) {
    fieldErrors.form = "Enter at least one measurement.";
  }

  const measuredAt = new Date(`${input.measuredAt}T00:00:00.000Z`);
  if (Number.isNaN(measuredAt.getTime())) {
    fieldErrors.measuredAt = "Choose a valid measurement date.";
  } else if (measuredAt.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
    fieldErrors.measuredAt = "Measurement date cannot be in the future.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, value: null, fieldErrors };
  }

  return {
    ok: true,
    value: {
      measuredAt,
      weightKg,
      heightCm,
      waistCm,
      systolic,
      diastolic,
      bmi: computeBmi(weightKg, heightCm),
      note: input.note?.trim() ? input.note.trim() : null,
    },
    fieldErrors,
  };
}
