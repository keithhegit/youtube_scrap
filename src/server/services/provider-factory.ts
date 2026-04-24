import type { AppConfig } from "../config";
import type { SearchRequest, SourceMode } from "../../shared/types";
import { MockYoutubeProvider } from "./providers/mock-provider";
import { YoutubeApiProvider } from "./providers/youtube-api-provider";
import type { YoutubeProvider } from "./providers/types";

export function resolveProvider(config: AppConfig, input: SearchRequest): {
  provider: YoutubeProvider;
  mode: SourceMode;
} {
  if (input.sourceMode === "mock") {
    return { provider: new MockYoutubeProvider(), mode: "mock" };
  }
  if (input.sourceMode === "youtube") {
    if (!config.youtubeApiKey) {
      throw new Error("YOUTUBE_API_KEY is required when sourceMode is set to youtube.");
    }
    return {
      provider: new YoutubeApiProvider(config.youtubeApiKey),
      mode: "youtube",
    };
  }
  if (config.youtubeDataSource === "youtube" && config.youtubeApiKey) {
    return {
      provider: new YoutubeApiProvider(config.youtubeApiKey),
      mode: "youtube",
    };
  }
  return { provider: new MockYoutubeProvider(), mode: "mock" };
}
