import { describe, expect, it } from "vitest";
import {
  isValidDateOnly,
  isValidTimeOfDay,
  utcToZonedTimeOfDay,
  zonedWallTimeToUtc,
} from "@/modules/appointments/time";

/**
 * Appointment time conversion. Clinics enter a wall-clock date and time; the
 * database stores UTC. Malaysia (UTC+8, no DST) plus a DST zone are both tested
 * so the helper is not silently KL-only.
 */

describe("appointment time conversion", () => {
  it("converts Kuala Lumpur wall time to UTC", () => {
    const instant = zonedWallTimeToUtc("2026-12-10", "14:30", "Asia/Kuala_Lumpur");
    expect(instant.toISOString()).toBe("2026-12-10T06:30:00.000Z");
  });

  it("handles midnight and end of day", () => {
    expect(
      zonedWallTimeToUtc("2026-12-10", "00:00", "Asia/Kuala_Lumpur").toISOString(),
    ).toBe("2026-12-09T16:00:00.000Z");
    expect(
      zonedWallTimeToUtc("2026-12-10", "23:59", "Asia/Kuala_Lumpur").toISOString(),
    ).toBe("2026-12-10T15:59:00.000Z");
  });

  it("respects a DST boundary (London, summer vs winter)", () => {
    expect(
      zonedWallTimeToUtc("2026-07-01", "09:00", "Europe/London").toISOString(),
    ).toBe("2026-07-01T08:00:00.000Z");
    expect(
      zonedWallTimeToUtc("2026-01-15", "09:00", "Europe/London").toISOString(),
    ).toBe("2026-01-15T09:00:00.000Z");
  });

  it("round-trips back to the same wall clock", () => {
    const instant = zonedWallTimeToUtc("2026-12-10", "08:05", "Asia/Kuala_Lumpur");
    expect(utcToZonedTimeOfDay(instant, "Asia/Kuala_Lumpur")).toBe("08:05");
  });

  it("rejects malformed input instead of guessing", () => {
    expect(() => zonedWallTimeToUtc("10-12-2026", "14:30", "Asia/Kuala_Lumpur")).toThrow();
    expect(() => zonedWallTimeToUtc("2026-12-10", "25:00", "Asia/Kuala_Lumpur")).toThrow();
    expect(() => zonedWallTimeToUtc("2026-02-30", "10:00", "Asia/Kuala_Lumpur")).toThrow();
  });

  it("validates date and time formats", () => {
    expect(isValidDateOnly("2026-12-10")).toBe(true);
    expect(isValidDateOnly("2026-13-01")).toBe(false);
    expect(isValidTimeOfDay("23:59")).toBe(true);
    expect(isValidTimeOfDay("24:00")).toBe(false);
    expect(isValidTimeOfDay("9:00")).toBe(false);
  });
});
