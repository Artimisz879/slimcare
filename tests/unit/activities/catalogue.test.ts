import { describe, expect, it } from "vitest";
import {
  ACTIVITIES,
  ACTIVITY_CATEGORIES,
  CATEGORY_LABELS,
  browseActivities,
  getActivity,
  matchesFilter,
  type Activity,
} from "@/modules/activities/catalog";

/**
 * Catalogue integrity + browse/search behaviour. These run without a database,
 * so a bad key, a missing step or a category typo fails the suite immediately.
 */

describe("activity catalogue", () => {
  it("has at least 40 curated activities", () => {
    expect(ACTIVITIES.length).toBeGreaterThanOrEqual(40);
  });

  it("uses unique stable keys", () => {
    const keys = ACTIVITIES.map((activity) => activity.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("only uses the curated low-impact categories", () => {
    for (const activity of ACTIVITIES) {
      expect(ACTIVITY_CATEGORIES).toContain(activity.category);
    }
  });

  it("gives every activity a summary, at least three steps and a safety note", () => {
    for (const activity of ACTIVITIES) {
      expect(activity.summary.length).toBeGreaterThan(20);
      expect(activity.steps.length).toBeGreaterThanOrEqual(3);
      expect(activity.safety.length).toBeGreaterThan(20);
      expect(activity.minutes).toBeGreaterThan(0);
      expect(activity.minutes).toBeLessThanOrEqual(60);
    }
  });

  it("avoids calorie, diagnosis and treatment claims", () => {
    const banned = [
      "calorie",
      "kcal",
      "burn fat",
      "guarantee",
      "diagnose",
      "cure",
      "prescribe",
    ];
    for (const activity of ACTIVITIES) {
      const text = [
        activity.name,
        activity.summary,
        activity.safety,
        ...activity.steps,
      ]
        .join(" ")
        .toLowerCase();
      for (const word of banned) {
        const pattern = new RegExp(`\b${word.replace(" ", "\s+")}\b`);
        expect(text, `${activity.key} mentions ${word}`).not.toMatch(pattern);
      }
    }
  });

  it("covers every category", () => {
    for (const category of ACTIVITY_CATEGORIES) {
      const count = ACTIVITIES.filter((a) => a.category === category).length;
      expect(count, `${CATEGORY_LABELS[category]} is empty`).toBeGreaterThan(0);
    }
  });
});

describe("activity browse and filter", () => {
  it("returns everything when no filter is applied", () => {
    expect(browseActivities().length).toBe(ACTIVITIES.length);
  });

  it("filters by category", () => {
    const walking = browseActivities({ category: "WALKING" });
    expect(walking.length).toBeGreaterThan(0);
    expect(walking.every((a) => a.category === "WALKING")).toBe(true);
  });

  it("filters by difficulty", () => {
    const gentle = browseActivities({ difficulty: "GENTLE" });
    expect(gentle.length).toBeGreaterThan(0);
    expect(gentle.every((a) => a.difficulty === "GENTLE")).toBe(true);
  });

  it("searches names, summaries and equipment case-insensitively", () => {
    const byName = browseActivities({ query: "STAIRS" });
    expect(byName.map((a) => a.key)).toContain("walk-stairs-gentle");

    const byEquipment = browseActivities({ query: "treadmill" });
    expect(byEquipment.map((a) => a.key)).toContain("walk-treadmill-20");

    const bySummary = browseActivities({ query: "shoulders" });
    expect(bySummary.length).toBeGreaterThan(0);
  });

  it("combines search with filters", () => {
    const results = browseActivities({ query: "stretch", category: "HOME" });
    expect(results.every((a) => a.category === "HOME")).toBe(true);
  });

  it("returns an empty list rather than throwing for nonsense input", () => {
    expect(browseActivities({ query: "zzzz-no-such-activity" })).toEqual([]);
    expect(matchesFilter(ACTIVITIES[0]!, { query: "" })).toBe(true);
  });

  it("looks activities up by key and rejects unknown keys", () => {
    const activity: Activity | null = getActivity("walk-easy-15");
    expect(activity?.category).toBe("WALKING");
    expect(getActivity("not-a-real-key")).toBeNull();
  });
});
