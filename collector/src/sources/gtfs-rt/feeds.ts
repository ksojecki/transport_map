export interface GtfsRtFeedConfig {
  readonly provider: string;
  readonly url: string;
  readonly timeoutMs: number;
}

export const DEFAULT_GTFS_RT_FEEDS = {
  gdansk: 'https://ckan2.multimediagdansk.pl/gtfs-rt?feed=tripUpdates',
  gdynia: 'https://api.zdiz.gdynia.pl/pt/gdynia-gtfs-rt-tripUpdates',
} as const;
