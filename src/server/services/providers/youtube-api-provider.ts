import type { SearchRequest } from "../../../shared/types";
import type {
  ProviderChannelDetails,
  ProviderVideoDetails,
  SearchSeed,
  YoutubeProvider,
} from "./types";

function chunk<T>(items: T[], size: number) {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

async function fetchJson<T>(url: URL) {
  const response = await fetch(url);
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`YouTube API request failed (${response.status}): ${body}`);
  }
  return (await response.json()) as T;
}

export class YoutubeApiProvider implements YoutubeProvider {
  readonly mode = "youtube" as const;

  constructor(private readonly apiKey: string) {}

  async searchVideos(input: SearchRequest): Promise<SearchSeed[]> {
    const url = new URL("https://www.googleapis.com/youtube/v3/search");
    url.searchParams.set("key", this.apiKey);
    url.searchParams.set("part", "snippet");
    url.searchParams.set("type", "video");
    url.searchParams.set("maxResults", String(input.maxResults));
    url.searchParams.set("order", "viewCount");
    url.searchParams.set("q", input.keyword);
    url.searchParams.set(
      "publishedAfter",
      new Date(Date.now() - input.lookbackDays * 86_400_000).toISOString(),
    );

    const payload = await fetchJson<{
      items: Array<{
        id: { videoId: string };
        snippet: {
          channelId: string;
          title: string;
          description: string;
          publishedAt: string;
          thumbnails?: { high?: { url?: string }; medium?: { url?: string }; default?: { url?: string } };
        };
      }>;
    }>(url);

    return payload.items.map((item, index) => ({
      youtubeVideoId: item.id.videoId,
      channelId: item.snippet.channelId,
      title: item.snippet.title,
      description: item.snippet.description,
      publishedAt: item.snippet.publishedAt,
      thumbnailUrl:
        item.snippet.thumbnails?.high?.url ??
        item.snippet.thumbnails?.medium?.url ??
        item.snippet.thumbnails?.default?.url ??
        "",
      searchPosition: index + 1,
      rawSearchSnapshot: {
        keyword: input.keyword,
        provider: "youtube",
        item,
      },
    }));
  }

  async getVideoDetails(videoIds: string[]): Promise<ProviderVideoDetails[]> {
    const results: ProviderVideoDetails[] = [];
    for (const ids of chunk(videoIds, 50)) {
      const url = new URL("https://www.googleapis.com/youtube/v3/videos");
      url.searchParams.set("key", this.apiKey);
      url.searchParams.set("part", "snippet,statistics");
      url.searchParams.set("id", ids.join(","));
      const payload = await fetchJson<{
        items: Array<{
          id: string;
          snippet: { channelId: string; channelTitle: string };
          statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
        }>;
      }>(url);
      for (const item of payload.items) {
        results.push({
          youtubeVideoId: item.id,
          channelId: item.snippet.channelId,
          channelTitle: item.snippet.channelTitle,
          views: Number(item.statistics?.viewCount ?? 0),
          likes: Number(item.statistics?.likeCount ?? 0),
          comments: Number(item.statistics?.commentCount ?? 0),
          rawVideoSnapshot: item,
        });
      }
    }
    return results;
  }

  async getChannelDetails(channelIds: string[]): Promise<ProviderChannelDetails[]> {
    const results: ProviderChannelDetails[] = [];
    for (const ids of chunk(channelIds, 50)) {
      const url = new URL("https://www.googleapis.com/youtube/v3/channels");
      url.searchParams.set("key", this.apiKey);
      url.searchParams.set("part", "snippet,statistics");
      url.searchParams.set("id", ids.join(","));
      const payload = await fetchJson<{
        items: Array<{
          id: string;
          snippet?: {
            title?: string;
            country?: string;
            thumbnails?: { default?: { url?: string }; medium?: { url?: string }; high?: { url?: string } };
          };
          statistics?: { subscriberCount?: string };
        }>;
      }>(url);
      for (const item of payload.items) {
        results.push({
          channelId: item.id,
          channelTitle: item.snippet?.title ?? "Unknown Channel",
          subscribers: Number(item.statistics?.subscriberCount ?? 0),
          country: item.snippet?.country ?? null,
          avatarUrl:
            item.snippet?.thumbnails?.high?.url ??
            item.snippet?.thumbnails?.medium?.url ??
            item.snippet?.thumbnails?.default?.url ??
            null,
          rawChannelSnapshot: item,
        });
      }
    }
    return results;
  }
}
