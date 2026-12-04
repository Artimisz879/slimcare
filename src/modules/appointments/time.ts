/**
 * Timezone helpers for appointment scheduling.
 *
 * Appointments are stored as UTC instants and rendered in the clinic's timezone.
 * Staff still enter a wall-clock date and time ("2026-12-10", "14:30"), so this
 * converts that local wall time into the correct instant without pulling in a
 * date library.
 */

const FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  const cached = FORMATTER_CACHE.get(timeZone);
  if (cached) {
    return cached;
  }
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  FORMATTER_CACHE.set(timeZone, formatter);
  return formatter;
}

/** Offset (ms) of the timezone at the given instant: localWallClock - utc. */
function offsetMs(instant: Date, timeZone: string): number {
  const parts = formatterFor(timeZone).formatToParts(instant);
  const pick = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  const asUtc = Date.UTC(
    pick("year"),
    pick("month") - 1,
    pick("day"),
    pick("hour") === 24 ? 0 : pick("hour"),
    pick("minute"),
    pick("second"),
  );
  return asUtc - instant.getTime();
}

export function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isValidTimeOfDay(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) {
    return false;
  }
  const [hours, minutes] = value.split(":").map(Number) as [number, number];
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

/**
 * Wall-clock date + time in `timeZone` → the matching UTC instant.
 * Applied twice so a DST boundary converges (Malaysia has none, but clinics in
 * other zones are not excluded by the schema).
 */
export function zonedWallTimeToUtc(
  dateOnly: string,
  timeOfDay: string,
  timeZone: string,
): Date {
  if (!isValidDateOnly(dateOnly) || !isValidTimeOfDay(timeOfDay)) {
    throw new Error("Invalid appointment date or time.");
  }
  const [year, month, day] = dateOnly.split("-").map(Number) as [number, number, number];
  const [hour, minute] = timeOfDay.split(":").map(Number) as [number, number];
  const naive = Date.UTC(year, month - 1, day, hour, minute, 0);
  let instant = new Date(naive - offsetMs(new Date(naive), timeZone));
  instant = new Date(naive - offsetMs(instant, timeZone));
  return instant;
}

/** Stored instant → "HH:mm" wall clock in the clinic timezone. */
export function utcToZonedTimeOfDay(instant: Date, timeZone: string): string {
  const parts = formatterFor(timeZone).formatToParts(instant);
  const pick = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "00";
  return `${pick("hour") === "24" ? "00" : pick("hour")}:${pick("minute")}`;
}
