import { z } from "zod";
import { DEFAULT_SEARCH_PARAMS, JOB_STAGES, RESULT_STATUSES } from "./rules";

export const searchRequestSchema = z.object({
  keyword: z.string().trim().min(2).max(120),
  lookbackDays: z.number().int().min(1).max(90).default(DEFAULT_SEARCH_PARAMS.lookbackDays),
  maxResults: z.number().int().min(10).max(50).default(DEFAULT_SEARCH_PARAMS.maxResults),
  minimumPreScore: z.number().min(0).max(100).default(DEFAULT_SEARCH_PARAMS.minimumPreScore),
  shortlistSize: z.number().int().min(1).max(30).default(DEFAULT_SEARCH_PARAMS.shortlistSize),
  minSubscribers: z.number().int().min(0).default(DEFAULT_SEARCH_PARAMS.minSubscribers),
  maxSubscribers: z.number().int().min(1).default(DEFAULT_SEARCH_PARAMS.maxSubscribers),
  sourceMode: z.enum(["auto", "mock", "youtube"]).default(DEFAULT_SEARCH_PARAMS.sourceMode),
});

export const shortlistRequestSchema = z.object({
  minimumPreScore: z.number().min(0).max(100),
  shortlistSize: z.number().int().min(1).max(30),
  minSubscribers: z.number().int().min(0),
  maxSubscribers: z.number().int().min(1),
  lookbackDays: z.number().int().min(1).max(90),
});

export const exportRequestSchema = z.object({
  shortlistedOnly: z.boolean().default(false),
});

export const jobStageSchema = z.enum(JOB_STAGES);
export const resultStatusSchema = z.enum(RESULT_STATUSES);

export type SearchRequestInput = z.infer<typeof searchRequestSchema>;
export type ShortlistRequestInput = z.infer<typeof shortlistRequestSchema>;
export type ExportRequestInput = z.infer<typeof exportRequestSchema>;
