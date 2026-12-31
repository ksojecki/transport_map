import { LIVE_TRAFFIC_META_NAME } from '@ksojecki/transport-heat-map-shared';

/** True only when the server injected `<meta name="live-traffic" content="true">` (staging with the feature flag on). */
export function isLiveTrafficEnabled(doc: Document | undefined = globalThis.document): boolean {
  return (
    doc
      ?.querySelector<HTMLMetaElement>(`meta[name="${LIVE_TRAFFIC_META_NAME}"]`)
      ?.getAttribute('content')
      ?.trim() === 'true'
  );
}
