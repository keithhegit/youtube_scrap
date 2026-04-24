import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import type { AppConfig } from "./config";
import { createId, nowIso, parseJson, stringifyJson } from "./utils";
import type {
  ExportRecord,
  JobEvent,
  JobRecord,
  QuotaSummary,
  ResultRecord,
  SearchRequest,
} from "../shared/types";

type JobRow = {
  id: string;
  keyword: string;
  stage: JobRecord["stage"];
  source_mode: JobRecord["sourceMode"];
  result_count: number;
  shortlisted_count: number;
  average_pre_score: number;
  input_params_json: string;
  scoring_version: string;
  filter_version: string;
  dedupe_version: string;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  finished_at: string | null;
  error_message: string | null;
};

type EventRow = {
  id: string;
  job_id: string;
  stage: JobEvent["stage"];
  message: string;
  payload_json: string;
  created_at: string;
};

type ResultRow = {
  id: string;
  job_id: string;
  youtube_video_id: string;
  channel_id: string;
  title: string;
  channel_title: string;
  thumbnail_url: string;
  avatar_url: string | null;
  description: string;
  published_at: string;
  country: string | null;
  subscribers: number;
  views: number;
  likes: number;
  comments: number;
  search_position: number;
  candidate_video_count: number;
  pre_score: number;
  opportunity_tier: ResultRecord["opportunityTier"];
  status: ResultRecord["status"];
  scoring_version: string;
  filter_version: string;
  dedupe_version: string;
  score_breakdown_json: string;
  raw_search_snapshot_json: string;
  raw_video_snapshot_json: string;
  raw_channel_snapshot_json: string;
  created_at: string;
  updated_at: string;
};

type ExportRow = {
  id: string;
  job_id: string;
  format: "xlsx";
  file_name: string;
  file_path: string;
  created_at: string;
};

type QuotaRow = {
  endpoint: string;
  units: number;
  requests: number;
};

export type PersistedResultInput = Omit<ResultRecord, "createdAt" | "updatedAt">;

export type CandidateVideoRowInput = {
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

export class AppRepository {
  readonly db: Database.Database;

  constructor(private readonly config: AppConfig) {
    fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });
    this.db = new Database(config.databasePath);
    this.db.pragma("journal_mode = WAL");
    this.migrate();
  }

  private migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY,
        keyword TEXT NOT NULL,
        stage TEXT NOT NULL,
        source_mode TEXT NOT NULL,
        result_count INTEGER NOT NULL DEFAULT 0,
        shortlisted_count INTEGER NOT NULL DEFAULT 0,
        average_pre_score REAL NOT NULL DEFAULT 0,
        input_params_json TEXT NOT NULL,
        scoring_version TEXT NOT NULL,
        filter_version TEXT NOT NULL,
        dedupe_version TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        started_at TEXT,
        finished_at TEXT,
        error_message TEXT
      );

      CREATE TABLE IF NOT EXISTS job_events (
        id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        stage TEXT NOT NULL,
        message TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS video_candidates (
        id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        youtube_video_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        published_at TEXT NOT NULL,
        thumbnail_url TEXT NOT NULL,
        search_position INTEGER NOT NULL,
        raw_search_snapshot_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS results (
        id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        youtube_video_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        title TEXT NOT NULL,
        channel_title TEXT NOT NULL,
        thumbnail_url TEXT NOT NULL,
        avatar_url TEXT,
        description TEXT NOT NULL,
        published_at TEXT NOT NULL,
        country TEXT,
        subscribers INTEGER NOT NULL,
        views INTEGER NOT NULL,
        likes INTEGER NOT NULL,
        comments INTEGER NOT NULL,
        search_position INTEGER NOT NULL,
        candidate_video_count INTEGER NOT NULL,
        pre_score REAL NOT NULL,
        opportunity_tier TEXT NOT NULL,
        status TEXT NOT NULL,
        scoring_version TEXT NOT NULL,
        filter_version TEXT NOT NULL,
        dedupe_version TEXT NOT NULL,
        score_breakdown_json TEXT NOT NULL,
        raw_search_snapshot_json TEXT NOT NULL,
        raw_video_snapshot_json TEXT NOT NULL,
        raw_channel_snapshot_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS exports (
        id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        format TEXT NOT NULL,
        file_name TEXT NOT NULL,
        file_path TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS quota_usage_logs (
        id TEXT PRIMARY KEY,
        job_id TEXT,
        bucket_date_pt TEXT NOT NULL,
        endpoint TEXT NOT NULL,
        units INTEGER NOT NULL,
        requests INTEGER NOT NULL,
        metadata_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_job_events_job_id ON job_events(job_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_video_candidates_job_id ON video_candidates(job_id, search_position);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_video_candidates_unique ON video_candidates(job_id, youtube_video_id);
      CREATE INDEX IF NOT EXISTS idx_results_job_id ON results(job_id, pre_score DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_results_unique_channel ON results(job_id, channel_id);
      CREATE INDEX IF NOT EXISTS idx_exports_job_id ON exports(job_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_quota_bucket_date ON quota_usage_logs(bucket_date_pt, endpoint);
    `);
  }

  createJob(input: {
    keyword: string;
    inputParams: SearchRequest;
    sourceMode: JobRecord["sourceMode"];
    scoringVersion: string;
    filterVersion: string;
    dedupeVersion: string;
  }) {
    const now = nowIso();
    const job: JobRecord = {
      id: createId("job"),
      keyword: input.keyword,
      stage: "queued",
      sourceMode: input.sourceMode,
      resultCount: 0,
      shortlistedCount: 0,
      averagePreScore: 0,
      inputParams: input.inputParams,
      scoringVersion: input.scoringVersion,
      filterVersion: input.filterVersion,
      dedupeVersion: input.dedupeVersion,
      createdAt: now,
      updatedAt: now,
      startedAt: null,
      finishedAt: null,
      errorMessage: null,
    };

    this.db
      .prepare(
        `INSERT INTO jobs (
          id, keyword, stage, source_mode, result_count, shortlisted_count, average_pre_score,
          input_params_json, scoring_version, filter_version, dedupe_version, created_at, updated_at,
          started_at, finished_at, error_message
        ) VALUES (
          @id, @keyword, @stage, @source_mode, @result_count, @shortlisted_count, @average_pre_score,
          @input_params_json, @scoring_version, @filter_version, @dedupe_version, @created_at, @updated_at,
          @started_at, @finished_at, @error_message
        )`,
      )
      .run({
        id: job.id,
        keyword: job.keyword,
        stage: job.stage,
        source_mode: job.sourceMode,
        result_count: job.resultCount,
        shortlisted_count: job.shortlistedCount,
        average_pre_score: job.averagePreScore,
        input_params_json: stringifyJson(job.inputParams),
        scoring_version: job.scoringVersion,
        filter_version: job.filterVersion,
        dedupe_version: job.dedupeVersion,
        created_at: job.createdAt,
        updated_at: job.updatedAt,
        started_at: job.startedAt,
        finished_at: job.finishedAt,
        error_message: job.errorMessage,
      });

    return job;
  }

  updateJob(jobId: string, patch: Partial<JobRecord>) {
    const current = this.getJob(jobId);
    if (!current) {
      throw new Error(`Job ${jobId} not found`);
    }

    const next: JobRecord = {
      ...current,
      ...patch,
      updatedAt: nowIso(),
    };

    this.db
      .prepare(
        `UPDATE jobs SET
          keyword = @keyword,
          stage = @stage,
          source_mode = @source_mode,
          result_count = @result_count,
          shortlisted_count = @shortlisted_count,
          average_pre_score = @average_pre_score,
          input_params_json = @input_params_json,
          scoring_version = @scoring_version,
          filter_version = @filter_version,
          dedupe_version = @dedupe_version,
          created_at = @created_at,
          updated_at = @updated_at,
          started_at = @started_at,
          finished_at = @finished_at,
          error_message = @error_message
        WHERE id = @id`,
      )
      .run({
        id: next.id,
        keyword: next.keyword,
        stage: next.stage,
        source_mode: next.sourceMode,
        result_count: next.resultCount,
        shortlisted_count: next.shortlistedCount,
        average_pre_score: next.averagePreScore,
        input_params_json: stringifyJson(next.inputParams),
        scoring_version: next.scoringVersion,
        filter_version: next.filterVersion,
        dedupe_version: next.dedupeVersion,
        created_at: next.createdAt,
        updated_at: next.updatedAt,
        started_at: next.startedAt,
        finished_at: next.finishedAt,
        error_message: next.errorMessage,
      });

    return next;
  }

  listJobs() {
    const rows = this.db
      .prepare<JobRow>("SELECT * FROM jobs ORDER BY created_at DESC LIMIT 20")
      .all();
    return rows.map((row) => this.mapJob(row));
  }

  getJob(jobId: string) {
    const row = this.db
      .prepare<JobRow>("SELECT * FROM jobs WHERE id = ?")
      .get(jobId);
    return row ? this.mapJob(row) : null;
  }

  addJobEvent(jobId: string, stage: JobEvent["stage"], message: string, payload: Record<string, unknown>) {
    const event: JobEvent = {
      id: createId("event"),
      jobId,
      stage,
      message,
      payload,
      createdAt: nowIso(),
    };

    this.db
      .prepare(
        `INSERT INTO job_events (id, job_id, stage, message, payload_json, created_at)
         VALUES (@id, @job_id, @stage, @message, @payload_json, @created_at)`,
      )
      .run({
        id: event.id,
        job_id: event.jobId,
        stage: event.stage,
        message: event.message,
        payload_json: stringifyJson(event.payload),
        created_at: event.createdAt,
      });

    return event;
  }

  listJobEvents(jobId: string) {
    const rows = this.db
      .prepare<EventRow>("SELECT * FROM job_events WHERE job_id = ? ORDER BY created_at ASC")
      .all(jobId);
    return rows.map((row) => ({
      id: row.id,
      jobId: row.job_id,
      stage: row.stage,
      message: row.message,
      payload: parseJson<Record<string, unknown>>(row.payload_json),
      createdAt: row.created_at,
    }));
  }

  replaceCandidates(jobId: string, rows: CandidateVideoRowInput[]) {
    const insert = this.db.prepare(`
      INSERT INTO video_candidates (
        id, job_id, youtube_video_id, channel_id, title, description, published_at,
        thumbnail_url, search_position, raw_search_snapshot_json
      ) VALUES (
        @id, @job_id, @youtube_video_id, @channel_id, @title, @description, @published_at,
        @thumbnail_url, @search_position, @raw_search_snapshot_json
      )
    `);

    const transaction = this.db.transaction((items: CandidateVideoRowInput[]) => {
      this.db.prepare("DELETE FROM video_candidates WHERE job_id = ?").run(jobId);
      for (const row of items) {
        insert.run({
          id: createId("seed"),
          job_id: row.jobId,
          youtube_video_id: row.youtubeVideoId,
          channel_id: row.channelId,
          title: row.title,
          description: row.description,
          published_at: row.publishedAt,
          thumbnail_url: row.thumbnailUrl,
          search_position: row.searchPosition,
          raw_search_snapshot_json: stringifyJson(row.rawSearchSnapshot),
        });
      }
    });

    transaction(rows);
  }

  replaceResults(jobId: string, results: PersistedResultInput[]) {
    const insert = this.db.prepare(`
      INSERT INTO results (
        id, job_id, youtube_video_id, channel_id, title, channel_title, thumbnail_url, avatar_url,
        description, published_at, country, subscribers, views, likes, comments, search_position,
        candidate_video_count, pre_score, opportunity_tier, status, scoring_version, filter_version,
        dedupe_version, score_breakdown_json, raw_search_snapshot_json, raw_video_snapshot_json,
        raw_channel_snapshot_json, created_at, updated_at
      ) VALUES (
        @id, @job_id, @youtube_video_id, @channel_id, @title, @channel_title, @thumbnail_url, @avatar_url,
        @description, @published_at, @country, @subscribers, @views, @likes, @comments, @search_position,
        @candidate_video_count, @pre_score, @opportunity_tier, @status, @scoring_version, @filter_version,
        @dedupe_version, @score_breakdown_json, @raw_search_snapshot_json, @raw_video_snapshot_json,
        @raw_channel_snapshot_json, @created_at, @updated_at
      )
    `);

    const transaction = this.db.transaction((items: PersistedResultInput[]) => {
      this.db.prepare("DELETE FROM results WHERE job_id = ?").run(jobId);
      for (const result of items) {
        const now = nowIso();
        insert.run({
          id: result.id,
          job_id: result.jobId,
          youtube_video_id: result.youtubeVideoId,
          channel_id: result.channelId,
          title: result.title,
          channel_title: result.channelTitle,
          thumbnail_url: result.thumbnailUrl,
          avatar_url: result.avatarUrl,
          description: result.description,
          published_at: result.publishedAt,
          country: result.country,
          subscribers: result.subscribers,
          views: result.views,
          likes: result.likes,
          comments: result.comments,
          search_position: result.searchPosition,
          candidate_video_count: result.candidateVideoCount,
          pre_score: result.preScore,
          opportunity_tier: result.opportunityTier,
          status: result.status,
          scoring_version: result.scoringVersion,
          filter_version: result.filterVersion,
          dedupe_version: result.dedupeVersion,
          score_breakdown_json: stringifyJson(result.scoreBreakdown),
          raw_search_snapshot_json: stringifyJson(result.rawSearchSnapshot),
          raw_video_snapshot_json: stringifyJson(result.rawVideoSnapshot),
          raw_channel_snapshot_json: stringifyJson(result.rawChannelSnapshot),
          created_at: now,
          updated_at: now,
        });
      }
    });

    transaction(results);
  }

  listResults(jobId: string) {
    const rows = this.db
      .prepare<ResultRow>("SELECT * FROM results WHERE job_id = ? ORDER BY pre_score DESC, search_position ASC")
      .all(jobId);
    return rows.map((row) => this.mapResult(row));
  }

  setShortlisted(jobId: string, shortlistedIds: string[]) {
    const reset = this.db.prepare(
      "UPDATE results SET status = 'candidate', updated_at = ? WHERE job_id = ?",
    );
    const shortlist = this.db.prepare(
      "UPDATE results SET status = 'shortlisted', updated_at = ? WHERE job_id = ? AND id = ?",
    );

    const transaction = this.db.transaction((ids: string[]) => {
      const now = nowIso();
      reset.run(now, jobId);
      for (const id of ids) {
        shortlist.run(now, jobId, id);
      }
    });

    transaction(shortlistedIds);
  }

  createExport(jobId: string, format: "xlsx", fileName: string, filePath: string) {
    const exportRecord: ExportRecord = {
      id: createId("export"),
      jobId,
      format,
      fileName,
      filePath,
      createdAt: nowIso(),
    };

    this.db
      .prepare(
        "INSERT INTO exports (id, job_id, format, file_name, file_path, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(
        exportRecord.id,
        exportRecord.jobId,
        exportRecord.format,
        exportRecord.fileName,
        exportRecord.filePath,
        exportRecord.createdAt,
      );

    return exportRecord;
  }

  listExports(jobId: string) {
    const rows = this.db
      .prepare<ExportRow>("SELECT * FROM exports WHERE job_id = ? ORDER BY created_at DESC")
      .all(jobId);
    return rows.map((row) => ({
      id: row.id,
      jobId: row.job_id,
      format: row.format,
      fileName: row.file_name,
      filePath: row.file_path,
      createdAt: row.created_at,
    }));
  }

  addQuotaUsage(input: {
    jobId: string | null;
    bucketDatePt: string;
    endpoint: string;
    units: number;
    requests: number;
    metadata: Record<string, unknown>;
  }) {
    this.db
      .prepare(
        `INSERT INTO quota_usage_logs (
          id, job_id, bucket_date_pt, endpoint, units, requests, metadata_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        createId("quota"),
        input.jobId,
        input.bucketDatePt,
        input.endpoint,
        input.units,
        input.requests,
        stringifyJson(input.metadata),
        nowIso(),
      );
  }

  getQuotaSummary(bucketDatePt: string, quotaLimit: number): QuotaSummary {
    const rows = this.db
      .prepare<QuotaRow>(
        `SELECT endpoint, SUM(units) AS units, SUM(requests) AS requests
         FROM quota_usage_logs WHERE bucket_date_pt = ?
         GROUP BY endpoint ORDER BY endpoint ASC`,
      )
      .all(bucketDatePt);

    const usedUnits = rows.reduce((sum, row) => sum + row.units, 0);
    return {
      bucketDatePt,
      quotaLimit,
      usedUnits,
      remainingUnits: Math.max(0, quotaLimit - usedUnits),
      usagePercent: quotaLimit === 0 ? 0 : Number(((usedUnits / quotaLimit) * 100).toFixed(2)),
      endpointBreakdown: rows.map((row) => ({
        endpoint: row.endpoint,
        units: row.units,
        requests: row.requests,
      })),
    };
  }

  private mapJob(row: JobRow): JobRecord {
    return {
      id: row.id,
      keyword: row.keyword,
      stage: row.stage,
      sourceMode: row.source_mode,
      resultCount: row.result_count,
      shortlistedCount: row.shortlisted_count,
      averagePreScore: row.average_pre_score,
      inputParams: parseJson<SearchRequest>(row.input_params_json),
      scoringVersion: row.scoring_version,
      filterVersion: row.filter_version,
      dedupeVersion: row.dedupe_version,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      errorMessage: row.error_message,
    };
  }

  private mapResult(row: ResultRow): ResultRecord {
    return {
      id: row.id,
      jobId: row.job_id,
      youtubeVideoId: row.youtube_video_id,
      channelId: row.channel_id,
      title: row.title,
      channelTitle: row.channel_title,
      thumbnailUrl: row.thumbnail_url,
      avatarUrl: row.avatar_url,
      description: row.description,
      publishedAt: row.published_at,
      country: row.country,
      subscribers: row.subscribers,
      views: row.views,
      likes: row.likes,
      comments: row.comments,
      searchPosition: row.search_position,
      candidateVideoCount: row.candidate_video_count,
      preScore: row.pre_score,
      opportunityTier: row.opportunity_tier,
      status: row.status,
      scoringVersion: row.scoring_version,
      filterVersion: row.filter_version,
      dedupeVersion: row.dedupe_version,
      scoreBreakdown: parseJson(row.score_breakdown_json),
      rawSearchSnapshot: parseJson(row.raw_search_snapshot_json),
      rawVideoSnapshot: parseJson(row.raw_video_snapshot_json),
      rawChannelSnapshot: parseJson(row.raw_channel_snapshot_json),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
