export const SCORING_VERSION = "pre-score-v1";
export const FILTER_VERSION = "shortlist-v1";
export const DEDUPE_VERSION = "channel-primary-v1";
export const TASK_STATE_VERSION = "job-state-v1";
export const DEFAULT_QUOTA_LIMIT = 10_000;
export const QUOTA_ENDPOINT_COST = {
  search: 100,
  videos: 1,
  channels: 1,
} as const;

export const DEFAULT_SEARCH_PARAMS = {
  keyword: "",
  lookbackDays: 21,
  maxResults: 30,
  minimumPreScore: 55,
  shortlistSize: 12,
  minSubscribers: 3_000,
  maxSubscribers: 50_000,
  sourceMode: "auto",
} as const;

export const JOB_STAGES = [
  "idle",
  "queued",
  "searching",
  "enriching",
  "scoring",
  "ready",
  "shortlisting",
  "exporting",
  "failed",
] as const;

export const RESULT_STATUSES = ["candidate", "shortlisted"] as const;

export type JobStage = (typeof JOB_STAGES)[number];
export type ResultStatus = (typeof RESULT_STATUSES)[number];
export type OpportunityTier = "A" | "B" | "C" | "D";

export type ScoreBreakdown = {
  daysSincePublish: number;
  engagementRate: number;
  commentRate: number;
  viewSubRatio: number;
  relativeVelocity: number;
  subFitScore: number;
  viewSubScore: number;
  engagementScore: number;
  commentScore: number;
  relativeVelocityScore: number;
  preScore: number;
  opportunityTier: OpportunityTier;
};

export type ScoreInput = {
  views: number;
  likes: number;
  comments: number;
  subscribers: number;
  publishedAt: string;
  now?: Date;
};

export function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

export function getSubFitScore(subscribers: number) {
  if (subscribers >= 3_000 && subscribers < 8_000) {
    return 0.7;
  }
  if (subscribers >= 8_000 && subscribers <= 30_000) {
    return 1;
  }
  if (subscribers > 30_000 && subscribers <= 50_000) {
    return 0.8;
  }
  if (subscribers > 50_000 && subscribers <= 100_000) {
    return 0.5;
  }
  return 0;
}

export function getOpportunityTier(preScore: number): OpportunityTier {
  if (preScore >= 85) {
    return "A";
  }
  if (preScore >= 70) {
    return "B";
  }
  if (preScore >= 55) {
    return "C";
  }
  return "D";
}

export function computeScore(input: ScoreInput): ScoreBreakdown {
  const now = input.now ?? new Date();
  const publishedAt = new Date(input.publishedAt);
  const diffMs = Math.max(0, now.getTime() - publishedAt.getTime());
  const daysSincePublish = Math.max(1, Math.ceil(diffMs / 86_400_000));
  const engagementRate = (input.likes + input.comments * 2) / Math.max(input.views, 1);
  const commentRate = input.comments / Math.max(input.views, 1);
  const viewSubRatio = input.views / Math.max(input.subscribers, 1);
  const relativeVelocity =
    input.views / daysSincePublish / Math.max(input.subscribers, 1);
  const subFitScore = getSubFitScore(input.subscribers);
  const viewSubScore = clamp(viewSubRatio / 0.4);
  const engagementScore = clamp(engagementRate / 0.05);
  const commentScore = clamp(commentRate / 0.005);
  const relativeVelocityScore = clamp(relativeVelocity / 0.02);
  const preScore =
    30 * subFitScore +
    30 * viewSubScore +
    20 * engagementScore +
    10 * commentScore +
    10 * relativeVelocityScore;

  return {
    daysSincePublish,
    engagementRate,
    commentRate,
    viewSubRatio,
    relativeVelocity,
    subFitScore,
    viewSubScore,
    engagementScore,
    commentScore,
    relativeVelocityScore,
    preScore: Number(preScore.toFixed(2)),
    opportunityTier: getOpportunityTier(preScore),
  };
}
