import { describe, expect, it } from "vitest";
import { computeScore, getOpportunityTier } from "../src/shared/rules";

describe("computeScore", () => {
  it("calculates a bounded pre score", () => {
    const score = computeScore({
      views: 18_000,
      likes: 900,
      comments: 120,
      subscribers: 12_000,
      publishedAt: "2026-04-20T00:00:00.000Z",
      now: new Date("2026-04-24T00:00:00.000Z"),
    });

    expect(score.preScore).toBeGreaterThan(0);
    expect(score.preScore).toBeLessThanOrEqual(100);
    expect(score.opportunityTier).toBe(getOpportunityTier(score.preScore));
  });
});
