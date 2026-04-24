import fs from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";
import type { AppRepository } from "../db";
import type { ResultRecord } from "../../shared/types";

export class ExportService {
  constructor(
    private readonly repository: AppRepository,
    private readonly exportsDir: string,
  ) {
    fs.mkdirSync(exportsDir, { recursive: true });
  }

  exportJob(jobId: string, results: ResultRecord[], shortlistedOnly: boolean) {
    const workbook = XLSX.utils.book_new();
    const rows = results
      .filter((result) => (shortlistedOnly ? result.status === "shortlisted" : true))
      .map((result) => ({
        Keyword: result.rawSearchSnapshot.keyword ?? "",
        Title: result.title,
        Channel: result.channelTitle,
        Country: result.country ?? "Unknown",
        Subscribers: result.subscribers,
        Views: result.views,
        Likes: result.likes,
        Comments: result.comments,
        EngagementRate: result.scoreBreakdown.engagementRate,
        CommentRate: result.scoreBreakdown.commentRate,
        ViewSubRatio: result.scoreBreakdown.viewSubRatio,
        RelativeVelocity: result.scoreBreakdown.relativeVelocity,
        PreScore: result.preScore,
        OpportunityTier: result.opportunityTier,
        Status: result.status,
        CandidateVideoCount: result.candidateVideoCount,
        VideoUrl: `https://www.youtube.com/watch?v=${result.youtubeVideoId}`,
        ChannelUrl: `https://www.youtube.com/channel/${result.channelId}`,
        PublishedAt: result.publishedAt,
        ScoringVersion: result.scoringVersion,
        FilterVersion: result.filterVersion,
        DedupeVersion: result.dedupeVersion,
      }));

    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), "Results");
    const fileName = `${jobId}_${shortlistedOnly ? "shortlisted" : "results"}_${Date.now()}.xlsx`;
    const filePath = path.resolve(this.exportsDir, fileName);
    XLSX.writeFile(workbook, filePath);
    return this.repository.createExport(jobId, "xlsx", fileName, filePath);
  }
}
