import { createApp } from "./app";
import { resolveConfig } from "./config";
import { AppRepository } from "./db";
import { ExportService } from "./services/export-service";
import { JobRunner } from "./services/job-runner";
import { QuotaService } from "./services/quota-service";

const config = resolveConfig();
const repository = new AppRepository(config);
const quotaService = new QuotaService(repository, config.youtubeQuotaLimit);
const exportService = new ExportService(repository, config.exportsDir);
const runner = new JobRunner(config, repository, quotaService, exportService);
const app = createApp(config, repository, runner, quotaService);

app.listen(config.port, () => {
  console.log(`youtube_scrap server listening on http://localhost:${config.port}`);
});
