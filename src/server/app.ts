import fs from "node:fs";
import path from "node:path";
import cors from "cors";
import express from "express";
import { exportRequestSchema, searchRequestSchema, shortlistRequestSchema } from "../shared/schemas";
import type { DashboardPayload } from "../shared/types";
import type { AppConfig } from "./config";
import type { AppRepository } from "./db";
import type { JobRunner } from "./services/job-runner";
import type { QuotaService } from "./services/quota-service";

function buildDashboardPayload(
  config: AppConfig,
  repository: AppRepository,
  quotaService: QuotaService,
  selectedJobId: string | null,
): DashboardPayload {
  const jobs = repository.listJobs();
  const activeJob =
    (selectedJobId ? repository.getJob(selectedJobId) : null) ?? jobs[0] ?? null;

  return {
    jobs,
    activeJob,
    results: activeJob ? repository.listResults(activeJob.id) : [],
    events: activeJob ? repository.listJobEvents(activeJob.id) : [],
    exports: activeJob ? repository.listExports(activeJob.id) : [],
    quota: quotaService.getSummary(),
    dataSource: activeJob?.sourceMode ?? config.youtubeDataSource,
  };
}

export function createApp(
  config: AppConfig,
  repository: AppRepository,
  runner: JobRunner,
  quotaService: QuotaService,
) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));
  app.use("/downloads", express.static(config.exportsDir));

  app.get("/api/health", (_request, response) => {
    response.json({ ok: true });
  });

  app.get("/api/dashboard", (request, response) => {
    const jobId = typeof request.query.jobId === "string" ? request.query.jobId : null;
    response.json(buildDashboardPayload(config, repository, quotaService, jobId));
  });

  app.post("/api/jobs/search", (request, response) => {
    const input = searchRequestSchema.parse(request.body);
    const job = runner.createSearchJob(input);
    response.status(202).json(job);
  });

  app.post("/api/jobs/:jobId/shortlist", (request, response) => {
    const payload = shortlistRequestSchema.partial().parse(request.body ?? {});
    const results = runner.generateShortlist(request.params.jobId, payload);
    response.json({ ok: true, results });
  });

  app.post("/api/jobs/:jobId/export", (request, response) => {
    const payload = exportRequestSchema.parse(request.body ?? {});
    const exportRecord = runner.exportJob(request.params.jobId, payload.shortlistedOnly);
    response.json({
      ok: true,
      export: exportRecord,
      downloadUrl: `${config.appBaseUrl}/downloads/${exportRecord.fileName}`,
    });
  });

  if (fs.existsSync(config.webDistDir)) {
    app.use(express.static(config.webDistDir));
    app.get("*", (request, response, next) => {
      if (request.path.startsWith("/api") || request.path.startsWith("/downloads")) {
        next();
        return;
      }
      response.sendFile(path.resolve(config.webDistDir, "index.html"));
    });
  }

  return app;
}
