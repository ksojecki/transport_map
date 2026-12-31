import L from 'leaflet';
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleMarker, Polyline, Tooltip, useMap } from 'react-leaflet';
import type { LiveTrafficResponse } from '@ksojecki/transport-heat-map-shared';
import { CoverageMapFrame } from '../map/components/CoverageMapFrame';
import { useDarkScheme } from '../map/hooks/useDarkScheme';
import { LIVE_NS } from './i18n';
import {
  classifyRoad,
  delayLevel,
  delayRadius,
  LIVE_LEVELS,
  liveGreyColors,
  liveScaleColors,
  type LiveDelay,
  type LiveLevel,
  type LiveRoad,
  type RoadReading,
  type RoadStatus,
} from './liveClassification';

const ROADS_PANE = 'liveRoadsPane';
const DELAYS_PANE = 'liveDelaysPane';
const FOCUS_ZOOM = 14;
/** Draw order: outdated and unbaselined roads first, the hottest last so they stay on top. */
const DRAW_ORDER: RoadStatus[] = ['outdated', 'noBaseline', ...LIVE_LEVELS];
const LEVEL_WEIGHT: Record<LiveLevel, number> = { quiet: 3, moderate: 4, busy: 5, veryBusy: 6 };

/** A list item asks the map to pan to a road or delay and open its tooltip. */
export interface LiveFocus {
  key: string;
  latitude: number;
  longitude: number;
}

export const roadKey = (road: LiveRoad) => `road:${road.segmentId}`;
export const delayKey = (delay: LiveDelay) => `delay:${delay.latitude},${delay.longitude}`;

/** Roads and delays in their own SVG panes, so delays always stack above roads. */
function createLiveRenderers(map: L.Map) {
  const roadsPane = map.getPane(ROADS_PANE) ?? map.createPane(ROADS_PANE);
  roadsPane.style.zIndex = '420';
  const delaysPane = map.getPane(DELAYS_PANE) ?? map.createPane(DELAYS_PANE);
  delaysPane.style.zIndex = '460';
  return { roads: L.svg({ pane: ROADS_PANE }), delays: L.svg({ pane: DELAYS_PANE }) };
}

function setLayer(registry: Map<string, L.Layer>, key: string, layer: L.Layer | null) {
  if (layer) {
    registry.set(key, layer);
  } else {
    registry.delete(key);
  }
}

/** Level roads by weight and colour; neutral and outdated ones are thinner and grey, outdated also dashed. */
function roadStyle(
  status: RoadStatus,
  colors: Record<LiveLevel, string>,
  greys: { neutral: string; outdated: string },
) {
  if (status === 'outdated') {
    return { color: greys.outdated, weight: 2, dashArray: '6 6' };
  }
  if (status === 'noBaseline') {
    return { color: greys.neutral, weight: 3, dashArray: undefined };
  }
  return { color: colors[status], weight: LEVEL_WEIGHT[status], dashArray: undefined };
}

function RoadTooltip({ road, reading }: { road: LiveRoad; reading: RoadReading }) {
  const { t } = useTranslation(LIVE_NS);
  const { status, ageMinutes } = reading;
  let statusText: string;
  if (status === 'outdated') {
    statusText = t('tooltip.outdated');
  } else if (status === 'noBaseline') {
    statusText = t('tooltip.noBaseline');
  } else {
    statusText = t('tooltip.level', { level: t(`legend.levels.${status}`) });
  }
  return (
    <Tooltip>
      <span className="block font-medium">{statusText}</span>
      <span className="block">{t('tooltip.intensity', { value: Math.round(road.intensity) })}</span>
      {road.usualBusy ? (
        <span className="block">{t('tooltip.usual', { value: Math.round(road.usualBusy) })}</span>
      ) : null}
      <span className="block">{t('tooltip.age', { minutes: ageMinutes })}</span>
    </Tooltip>
  );
}

function DelayTooltip({ delay }: { delay: LiveDelay }) {
  const { t } = useTranslation(LIVE_NS);
  return (
    <Tooltip>
      <span className="block font-medium">{t('tooltip.stop', { name: delay.stopName })}</span>
      <span className="block">
        {t('tooltip.median', { minutes: Math.round(delay.medianDelaySec / 60) })}
      </span>
      <span className="block">{t('tooltip.trips', { count: delay.tripCount })}</span>
    </Tooltip>
  );
}

interface LiveLayersProps {
  data: LiveTrafficResponse | undefined;
  nowMs: number;
  showRoads: boolean;
  showDelays: boolean;
  focus: LiveFocus | null;
  dark: boolean;
}

function DelayMarkers({
  delays,
  colors,
  dark,
  renderer,
  register,
}: {
  delays: LiveDelay[];
  colors: Record<LiveLevel, string>;
  dark: boolean;
  renderer: L.Renderer;
  register: (key: string, layer: L.Layer | null) => void;
}) {
  const outline = dark ? '#111827' : '#ffffff';
  return delays.map((delay) => (
    <CircleMarker
      key={delayKey(delay)}
      center={[delay.latitude, delay.longitude]}
      radius={delayRadius(delay.tripCount)}
      pathOptions={{
        color: outline,
        weight: 2,
        fillColor: colors[delayLevel(delay.medianDelaySec)],
        // Single-vehicle cells stay readable without reading as a hot area.
        fillOpacity: delay.tripCount === 1 ? 0.5 : 1,
      }}
      renderer={renderer}
      ref={(layer) => register(delayKey(delay), layer)}
    >
      <DelayTooltip delay={delay} />
    </CircleMarker>
  ));
}

function LiveLayers({ data, nowMs, showRoads, showDelays, focus, dark }: LiveLayersProps) {
  const map = useMap();
  const layers = useRef(new Map<string, L.Layer>());
  const renderers = useMemo(() => createLiveRenderers(map), [map]);
  const colors = liveScaleColors(dark);
  const greys = liveGreyColors(dark);
  const register = (key: string, layer: L.Layer | null) => setLayer(layers.current, key, layer);

  useEffect(() => {
    if (!focus) {
      return;
    }
    map.setView([focus.latitude, focus.longitude], Math.max(map.getZoom(), FOCUS_ZOOM));
    layers.current.get(focus.key)?.openTooltip();
  }, [focus, layers, map]);

  const roads = (data?.roads ?? [])
    .map((road) => ({ road, reading: classifyRoad(road, nowMs) }))
    .toSorted(
      (first, second) =>
        DRAW_ORDER.indexOf(first.reading.status) - DRAW_ORDER.indexOf(second.reading.status),
    );

  return (
    <>
      {showRoads
        ? roads.map(({ road, reading }) => (
            <Polyline
              key={roadKey(road)}
              positions={road.coordinates.map(([longitude, latitude]): [number, number] => [
                latitude,
                longitude,
              ])}
              pathOptions={{ ...roadStyle(reading.status, colors, greys), opacity: 0.9 }}
              renderer={renderers.roads}
              ref={(layer) => register(roadKey(road), layer)}
            >
              <RoadTooltip road={road} reading={reading} />
            </Polyline>
          ))
        : null}
      {showDelays ? (
        <DelayMarkers
          colors={colors}
          dark={dark}
          delays={data?.delays ?? []}
          register={register}
          renderer={renderers.delays}
        />
      ) : null}
    </>
  );
}

export function LiveMap(props: Omit<LiveLayersProps, 'dark'>) {
  const { t } = useTranslation(LIVE_NS);
  const dark = useDarkScheme();

  return (
    <CoverageMapFrame ariaLabel={t('page.aria')} dark={dark}>
      <LiveLayers {...props} dark={dark} />
    </CoverageMapFrame>
  );
}
