import type { JobStage, OpportunityTier, ResultStatus, ScoreBreakdown } from "./rules";

export type SourceMode = "mock" | "youtube";

export type SearchRequest = {
  keyword: string;
  lookbackDays: number;
  maxResults: number;
  minimumPreScore: number;
  shortlistSize: number;
  minSubscribers: number;
  maxSubscribers: number;
  sourceMode: "auto" | SourceMode;
};

export type JobRecord = {
  id: string;
  keyword: string;
  stage: JobStage;
  sourceMode: SourceMode;
  resultCount: number;
  shortlistedCount: number;
  averagePreScore: number;
  inputParams: SearchRequest;
  scoringVersion: string;
  filterVersion: string;
  dedupeVersion: string;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  errorMessage: string | null;
};

export type JobEvent = {
  id: string;
  jobId: string;
  stage: JobStage;
  message: string;
  payload: Record<string, unknown>;
  createdAt: string;
};

export type CandidateVideo = {
  jobId: string;
  youtubeVideoId: string;
  channelId: string;
  title: string;
  description: string;
  publishedAt: string;
  thumbnailUrl: string;
  searchPosition: number;
  rawSearchSnapshot: Record<string, unknown>;
};

export type EnrichedVideo = CandidateVideo & {
  channelTitle: string;
  views: number;
  likes: number;
  comments: number;
  rawVideoSnapshot: Record<string, unknown>;
};

export type EnrichedChannel = {
  channelId: string;
  channelTitle: string;
  subscribers: number;
  country: string | null;
  avatarUrl: string | null;
  rawChannelSnapshot: Record<string, unknown>;
};

export type ResultRecord = {
  id: string;
  jobId: string;
  youtubeVideoId: string;
  channelId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  avatarUrl: string | null;
  description: string;
  publishedAt: string;
  country: string | null;
  subscribers: number;
  views: number;
  likes: number;
  comments: number;
  searchPosition: number;
  candidateVideoCount: number;
  preScore: number;
  opportunityTier: OpportunityTier;
  status: ResultStatus;
  scoringVersion: string;
  filterVersion: string;
  dedupeVersion: string;
  scoreBreakdown: ScoreBreakdown;
  rawSearchSnapshot: Record<string, unknown>;
  rawVideoSnapshot: Record<string, unknown>;
  rawChannelSnapshot: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type ExportRecord = {
  id: string;
  jobId: string;
  format: "xlsx";
  fileName: string;
  filePath: string;
  createdAt: string;
};

export type QuotaSummary = {
  bucketDatePt: string;
  quotaLimit: number;
  usedUnits: number;
  remainingUnits: number;
  usagePercent: number;
  endpointBreakdown: Array<{ endpoint: string; units: number; requests: number }>;
};

export type DashboardPayload = {
  jobs: JobRecord[];
  activeJob: JobRecord | null;
  results: ResultRecord[];
  events: JobEvent[];
  exports: ExportRecord[];
  quota: QuotaSummary;
  dataSource: SourceMode;
};
