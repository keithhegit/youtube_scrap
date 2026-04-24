import path from "node:path";
import { DEFAULT_QUOTA_LIMIT } from "../shared/rules";

export type AppConfig = {
  port: number;
  appBaseUrl: string;
  youtubeApiKey: string | null;
  youtubeDataSource: "mock" | "youtube";
  youtubeQuotaLimit: number;
  databasePath: string;
  exportsDir: string;
  webDistDir: string;
};

export function resolveConfig(): AppConfig {
  const rootDir = process.cwd();
  const databasePath = process.env.DATABASE_PATH
    ? path.resolve(rootDir, process.env.DATABASE_PATH)
    : path.resolve(rootDir, "data/youtube_scrap.db");

  return {
    port: Number(process.env.PORT ?? 8787),
    appBaseUrl: process.env.APP_BASE_URL ?? "http://localhost:8787",
    youtubeApiKey: process.env.YOUTUBE_API_KEY?.trim() || null,
    youtubeDataSource: process.env.YOUTUBE_DATA_SOURCE === "youtube" ? "youtube" : "mock",
    youtubeQuotaLimit: Number(process.env.YOUTUBE_QUOTA_LIMIT ?? DEFAULT_QUOTA_LIMIT),
    databasePath,
    exportsDir: path.resolve(rootDir, "data/exports"),
    webDistDir: path.resolve(rootDir, "dist/web"),
  };
}
