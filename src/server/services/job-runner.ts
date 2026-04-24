import {
  computeScore,
  DEDUPE_VERSION,
  FILTER_VERSION,
  QUOTA_ENDPOINT_COST,
  SCORING_VERSION,
} from "../../shared/rules";
import type { JobRecord, ResultRecord, SearchRequest } from "../../shared/types";
import type { AppConfig } from "../config";
import type { AppRepository, PersistedResultInput } from "../db";
import { average, createId, nowIso } from "../utils";
import { ExportService } from "./export-service";
import { resolveProvider } from "./provider-factory";
import { QuotaService } from "./quota-service";
import type { ProviderChannelDetails, ProviderVideoDetails, SearchSeed } from "./providers/types";

function chunk<T>(items: T[], size: number) {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

export class JobRunner {
  private readonly activeJobs = new Set<string>();

  constructor(
    private readonly config: AppConfig,
    private readonly repository: AppRepository,
    private readonly quotaService: QuotaService,
    private readonly exportService: ExportService,
  ) {}

  createSearchJob(input: SearchRequest) {
    const { mode } = resolveProvider(this.config, input);
    const job = this.repository.createJob({
      keyword: input.keyword,
      inputParams: input,
      sourceMode: mode,
      scoringVersion: SCORING_VERSION,
      filterVersion: FILTER_VERSION,
      dedupeVersion: DEDUPE_VERSION,
    });
    this.repository.addJobEvent(job.id, "queued", "Search job created.", { input });
    void this.runJob(job.id);
    return job;
  }

  async runJob(jobId: string) {
    if (this.activeJobs.has(jobId)) {
      return;
    }
    this.activeJobs.add(jobId);
    try {
      const job = this.repository.getJob(jobId);
      if (!job) {
        throw new Error(`Job ${jobId} not found`);
      }

      const { provider, mode } = resolveProvider(this.config, job.inputParams);
      this.repository.updateJob(jobId, {
        stage: "searching",
        sourceMode: mode,
        startedAt: job.startedAt ?? nowIso(),
        errorMessage: null,
      });
      this.repository.addJobEvent(jobId, "searching", "Searching candidate videos.", {
        sourceMode: mode,
      });

      const searchSeeds = await provider.searchVideos(job.inputParams);
      this.repository.replaceCandidates(
        jobId,
        searchSeeds.map((seed) => ({
          jobId,
          youtubeVideoId: seed.youtubeVideoId,
          channelId: seed.channelId,
          title: seed.title,
          description: seed.description,
          publishedAt: seed.publishedAt,
          thumbnailUrl: seed.thumbnailUrl,
          searchPosition: seed.searchPosition,
          rawSearchSnapshot: seed.rawSearchSnapshot,
        })),
      );
      this.quotaService.logUsage({
        endpoint: "search.list",
        requests: 1,
        unitsPerRequest: QUOTA_ENDPOINT_COST.search,
        jobId,
        metadata: {
          sourceMode: mode,
          keyword: job.inputParams.keyword,
          resultCount: searchSeeds.length,
        },
      });

      this.repository.updateJob(jobId, { stage: "enriching" });
      this.repository.addJobEvent(jobId, "enriching", "Fetching video and channel metrics.", {
        searchSeedCount: searchSeeds.length,
      });

      const videoIds = searchSeeds.map((seed) => seed.youtubeVideoId);
      const videoDetails = await provider.getVideoDetails(videoIds);
      this.quotaService.logUsage({
        endpoint: "videos.list",
        requests: Math.max(1, chunk(videoIds, 50).length),
        unitsPerRequest: QUOTA_ENDPOINT_COST.videos,
        jobId,
        metadata: {
          itemCount: videoIds.length,
        },
      });

      const channelIds = [...new Set(searchSeeds.map((seed) => seed.channelId))];
      const channelDetails = await provider.getChannelDetails(channelIds);
      this.quotaService.logUsage({
        endpoint: "channels.list",
        requests: Math.max(1, chunk(channelIds, 50).length),
        unitsPerRequest: QUOTA_ENDPOINT_COST.channels,
        jobId,
        metadata: {
          itemCount: channelIds.length,
        },
      });

      this.repository.updateJob(jobId, { stage: "scoring" });
      this.repository.addJobEvent(jobId, "scoring", "Scoring and deduplicating channels.", {
        channelCount: channelIds.length,
      });

      const persistedResults = this.buildResults(job, searchSeeds, videoDetails, channelDetails);
      this.repository.replaceResults(jobId, persistedResults);

      const shortlistedCount = persistedResults.filter((result) => result.status === "shortlisted").length;
      const averagePreScore = average(persistedResults.map((result) => result.preScore));
      this.repository.updateJob(jobId, {
        stage: "ready",
        resultCount: persistedResults.length,
        shortlistedCount,
        averagePreScore,
        finishedAt: nowIso(),
      });
      this.repository.addJobEvent(jobId, "ready", "Results ready for review and shortlist generation.", {
        resultCount: persistedResults.length,
        averagePreScore,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown job failure";
      this.repository.updateJob(jobId, {
        stage: "failed",
        errorMessage: message,
      });
      this.repository.addJobEvent(jobId, "failed", "Job failed.", { error: message });
    } finally {
      this.activeJobs.delete(jobId);
    }
  }

  generateShortlist(jobId: string, input?: Partial<SearchRequest>) {
    const job = this.requireJob(jobId);
    const shortlistConfig = {
      ...job.inputParams,
      ...input,
    };

    this.repository.updateJob(jobId, { stage: "shortlisting" });
    this.repository.addJobEvent(jobId, "shortlisting", "Generating shortlist.", shortlistConfig);

    const results = this.repository.listResults(jobId);
    const shortlisted = results
      .filter((result) => {
        const ageDays = Math.max(
          1,
          Math.ceil((Date.now() - new Date(result.publishedAt).getTime()) / 86_400_000),
        );
        return (
          result.subscribers >= shortlistConfig.minSubscribers &&
          result.subscribers <= shortlistConfig.maxSubscribers &&
          ageDays <= shortlistConfig.lookbackDays &&
          result.views >= 3_000 &&
          result.preScore >= shortlistConfig.minimumPreScore
        );
      })
      .sort((left, right) => {
        if (right.preScore !== left.preScore) {
          return right.preScore - left.preScore;
        }
        return left.searchPosition - right.searchPosition;
      })
      .slice(0, shortlistConfig.shortlistSize);

    this.repository.setShortlisted(
      jobId,
      shortlisted.map((result) => result.id),
    );

    const refreshed = this.repository.listResults(jobId);
    const shortlistedCount = refreshed.filter((result) => result.status === "shortlisted").length;
    this.repository.updateJob(jobId, {
      stage: "ready",
      shortlistedCount,
      averagePreScore: average(refreshed.map((result) => result.preScore)),
    });
    this.repository.addJobEvent(jobId, "ready", "Shortlist generated.", {
      shortlistedCount,
      shortlistSize: shortlistConfig.shortlistSize,
    });

    return refreshed;
  }

  exportJob(jobId: string, shortlistedOnly: boolean) {
    this.requireJob(jobId);
    const results = this.repository.listResults(jobId);
    this.repository.updateJob(jobId, { stage: "exporting" });
    const exportRecord = this.exportService.exportJob(jobId, results, shortlistedOnly);
    this.repository.addJobEvent(jobId, "exporting", "Export generated.", {
      exportId: exportRecord.id,
      shortlistedOnly,
    });
    this.repository.updateJob(jobId, { stage: "ready" });
    return exportRecord;
  }

  private requireJob(jobId: string) {
    const job = this.repository.getJob(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }
    return job;
  }

  private buildResults(
    job: JobRecord,
    searchSeeds: SearchSeed[],
    videoDetails: ProviderVideoDetails[],
    channelDetails: ProviderChannelDetails[],
  ) {
    const videoMap = new Map(videoDetails.map((item) => [item.youtubeVideoId, item]));
    const channelMap = new Map(channelDetails.map((item) => [item.channelId, item]));
    const candidates = searchSeeds
      .map((seed) => {
        const video = videoMap.get(seed.youtubeVideoId);
        const channel = channelMap.get(seed.channelId);
        if (!video || !channel) {
          return null;
        }
        const scoreBreakdown = computeScore({
          views: video.views,
          likes: video.likes,
          comments: video.comments,
          subscribers: channel.subscribers,
          publishedAt: seed.publishedAt,
        });
        return {
          seed,
          video,
          channel,
          scoreBreakdown,
        };
      })
      .filter(Boolean) as Array<{
      seed: SearchSeed;
      video: ProviderVideoDetails;
      channel: ProviderChannelDetails;
      scoreBreakdown: ReturnType<typeof computeScore>;
    }>;

    const grouped = new Map<string, typeof candidates>();
    for (const candidate of candidates) {
      const existing = grouped.get(candidate.channel.channelId) ?? [];
      existing.push(candidate);
      grouped.set(candidate.channel.channelId, existing);
    }

    const results: PersistedResultInput[] = [];
    for (const [, group] of grouped) {
      const sorted = [...group].sort((left, right) => {
        if (right.scoreBreakdown.preScore !== left.scoreBreakdown.preScore) {
          return right.scoreBreakdown.preScore - left.scoreBreakdown.preScore;
        }
        return left.seed.searchPosition - right.seed.searchPosition;
      });
      const best = sorted[0];
      results.push({
        id: createId("result"),
        jobId: job.id,
        youtubeVideoId: best.seed.youtubeVideoId,
        channelId: best.channel.channelId,
        title: best.seed.title,
        channelTitle: best.channel.channelTitle || best.video.channelTitle,
        thumbnailUrl: best.seed.thumbnailUrl,
        avatarUrl: best.channel.avatarUrl,
        description: best.seed.description,
        publishedAt: best.seed.publishedAt,
        country: best.channel.country,
        subscribers: best.channel.subscribers,
        views: best.video.views,
        likes: best.video.likes,
        comments: best.video.comments,
        searchPosition: best.seed.searchPosition,
        candidateVideoCount: group.length,
        preScore: best.scoreBreakdown.preScore,
        opportunityTier: best.scoreBreakdown.opportunityTier,
        status: "candidate",
        scoringVersion: SCORING_VERSION,
        filterVersion: FILTER_VERSION,
        dedupeVersion: DEDUPE_VERSION,
        scoreBreakdown: best.scoreBreakdown,
        rawSearchSnapshot: {
          ...best.seed.rawSearchSnapshot,
          keyword: job.keyword,
          competingVideos: group.map((entry) => ({
            videoId: entry.seed.youtubeVideoId,
            preScore: entry.scoreBreakdown.preScore,
            searchPosition: entry.seed.searchPosition,
          })),
        },
        rawVideoSnapshot: best.video.rawVideoSnapshot,
        rawChannelSnapshot: best.channel.rawChannelSnapshot,
      });
    }

    return results.sort((left, right) => {
      if (right.preScore !== left.preScore) {
        return right.preScore - left.preScore;
      }
      return left.searchPosition - right.searchPosition;
    });
  }
}
