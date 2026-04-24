import { Buffer } from "node:buffer";
import type { SearchRequest } from "../../../shared/types";
import type {
  ProviderChannelDetails,
  ProviderVideoDetails,
  SearchSeed,
  YoutubeProvider,
} from "./types";

const countries = ["US", "GB", "CA", "AU", "DE", "FR", "JP", "KR", "SG", null] as const;
const adjectives = ["Signal", "Radar", "Studio", "Lab", "Field", "Scope", "Pulse", "Forge"];
const nouns = ["Creators", "Growth", "Stories", "Playbook", "Breakdown", "Reports", "Motion"];

function hashString(input: string) {
  let hash = 0;
  for (const char of input) {
    hash = (hash << 5) - hash + char.charCodeAt(0);
    hash |= 0;
  }
  return Math.abs(hash);
}

function seededInt(seed: string, min: number, max: number) {
  const hash = hashString(seed);
  return min + (hash % (max - min + 1));
}

function seededFloat(seed: string, min: number, max: number) {
  return min + ((hashString(seed) % 10_000) / 10_000) * (max - min);
}

function createAvatarDataUrl(label: string) {
  const initials = label
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((chunk) => chunk[0]?.toUpperCase() ?? "")
    .join("");
  const hue = seededInt(label, 180, 330);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="24" fill="hsl(${hue},70%,38%)"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" font-family="Arial" font-size="32" fill="white">${initials}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

export class MockYoutubeProvider implements YoutubeProvider {
  readonly mode = "mock" as const;

  async searchVideos(input: SearchRequest): Promise<SearchSeed[]> {
    const keywordKey = input.keyword.toLowerCase().trim();
    const total = Math.min(Math.max(input.maxResults, 10), 50);
    const uniqueChannels = Math.max(12, Math.floor(total * 0.65));
    const channelIds = Array.from({ length: uniqueChannels }, (_, index) => {
      return `mock_channel_${seededInt(`${keywordKey}_channel_${index}`, 1000, 9999)}_${index}`;
    });

    return Array.from({ length: total }, (_, index) => {
      const channelId = channelIds[index % channelIds.length];
      const topic = input.keyword
        .split(/\s+/)
        .filter(Boolean)
        .map((token) => token[0]?.toUpperCase() + token.slice(1))
        .join(" ");
      const title = `${adjectives[index % adjectives.length]} ${topic} ${nouns[index % nouns.length]}`;
      const description = `Mock discovery result for ${input.keyword}, position ${index + 1}.`;
      const daysAgo = seededInt(`${keywordKey}_${index}_days`, 1, input.lookbackDays);
      const publishedAt = new Date(Date.now() - daysAgo * 86_400_000).toISOString();
      return {
        youtubeVideoId: `mock_video_${seededInt(`${keywordKey}_video_${index}`, 10_000, 99_999)}_${index}`,
        channelId,
        title,
        description,
        publishedAt,
        thumbnailUrl: createAvatarDataUrl(title),
        searchPosition: index + 1,
        rawSearchSnapshot: {
          keyword: input.keyword,
          position: index + 1,
          provider: "mock",
        },
      };
    });
  }

  async getVideoDetails(videoIds: string[]): Promise<ProviderVideoDetails[]> {
    return videoIds.map((videoId, index) => {
      const channelId = `mock_channel_${videoId.split("_")[2] ?? index}_${index % 20}`;
      const channelTitle = `${adjectives[index % adjectives.length]} ${nouns[index % nouns.length]}`;
      return {
        youtubeVideoId: videoId,
        channelId,
        channelTitle,
        views: seededInt(`${videoId}_views`, 3_200, 140_000),
        likes: seededInt(`${videoId}_likes`, 120, 8_000),
        comments: seededInt(`${videoId}_comments`, 20, 900),
        rawVideoSnapshot: {
          id: videoId,
          provider: "mock",
        },
      };
    });
  }

  async getChannelDetails(channelIds: string[]): Promise<ProviderChannelDetails[]> {
    return channelIds.map((channelId, index) => {
      const channelTitle = `${adjectives[index % adjectives.length]} ${nouns[(index + 2) % nouns.length]}`;
      return {
        channelId,
        channelTitle,
        subscribers: seededInt(`${channelId}_subs`, 2_500, 95_000),
        country: countries[index % countries.length],
        avatarUrl: createAvatarDataUrl(channelTitle),
        rawChannelSnapshot: {
          id: channelId,
          provider: "mock",
        },
      };
    });
  }
}
