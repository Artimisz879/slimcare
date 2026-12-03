import { describe, expect, it } from "vitest";
import {
  defaultReportRange,
  rangeToInterval,
  reportRangeSchema,
} from "@/modules/reporting/schemas";

describe("report date ranges", () => {
  it("defaults to the last 30 UTC days inclusive", () => {
    const range = defaultReportRange(new Date("2026-12-04T10:00:00.000Z"));
    expect(range).toEqual({ from: "2026-11-05", to: "2026-12-04" });
  });

  it("rejects invalid and reversed ranges", () => {
    expect(reportRangeSchema.safeParse({ from: "2026-02-30", to: "2026-03-01" }).success).toBe(false);
    expect(reportRangeSchema.safeParse({ from: "2026-03-02", to: "2026-03-01" }).success).toBe(false);
    expect(reportRangeSchema.safeParse({ from: "2026-03-01", to: "not-a-date" }).success).toBe(false);
  });

  it("converts an inclusive date range to a half-open interval", () => {
    const { start, endExclusive } = rangeToInterval("2026-01-01", "2026-01-31");
    expect(start.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(endExclusive.toISOString()).toBe("2026-02-01T00:00:00.000Z");
  });
});
