import type { EnrichedChannel, EnrichedVideo, SearchRequest, SourceMode } from "../../../shared/types";

export type SearchSeed = {
  youtubeVideoId: string;
  channelId: string;
  title: string;
  description: string;
  publishedAt: string;
  thumbnailUrl: string;
  searchPosition: number;
  rawSearchSnapshot: Record<string, unknown>;
};

export type ProviderVideoDetails = Pick<
  EnrichedVideo,
  "youtubeVideoId" | "channelId" | "channelTitle" | "views" | "likes" | "comments" | "rawVideoSnapshot"
>;

export type ProviderChannelDetails = EnrichedChannel;

export interface YoutubeProvider {
  readonly mode: SourceMode;
  searchVideos(input: SearchRequest): Promise<SearchSeed[]>;
  getVideoDetails(videoIds: string[]): Promise<ProviderVideoDetails[]>;
  getChannelDetails(channelIds: string[]): Promise<ProviderChannelDetails[]>;
}
