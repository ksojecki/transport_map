import L from 'leaflet';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleMarker, Polyline, Tooltip, useMap } from 'react-leaflet';
import type { LiveTrafficResponse } from '@ksojecki/transport-heat-map-shared';
import { CoverageMapFrame } from '../map/components/CoverageMapFrame';
import { useDarkScheme } from '../map/hooks/useDarkScheme';
import { LIVE_NS } from './i18n';
import {
  classifyRoad,
  classifyRoadSpeed,
  delayLevel,
  delayRadius,
  LIVE_LEVELS,
  liveGreyColors,
  liveScaleColors,
  type LiveDelay,
  type LiveLevel,
  type LiveRoad,
  type LiveRoadSpeed,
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
export const speedKey = (road: LiveRoadSpeed) => `speed:${road.segmentId}`;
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

/** Status and age around the road's own lines (intensity, or speed against usual). */
function RoadTooltip({ reading, children }: { reading: RoadReading; children: ReactNode }) {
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
      {children}
      <span className="block">{t('tooltip.age', { minutes: ageMinutes })}</span>
    </Tooltip>
  );
}

function linePositions(coordinates: LiveRoad['coordinates']): [number, number][] {
  return coordinates.map(([longitude, latitude]): [number, number] => [latitude, longitude]);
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

/** Intensity and speed roads share one pane and draw order, so the hottest stay on top across both. */
function RoadLines({
  data,
  nowMs,
  colors,
  greys,
  renderer,
  register,
}: {
  data: LiveTrafficResponse | undefined;
  nowMs: number;
  colors: Record<LiveLevel, string>;
  greys: { neutral: string; outdated: string };
  renderer: L.Renderer;
  register: (key: string, layer: L.Layer | null) => void;
}) {
  const { t } = useTranslation(LIVE_NS);
  const roads = [
    ...(data?.roads ?? []).map((road) => {
      const reading = classifyRoad(road, nowMs);
      return {
        key: roadKey(road),
        coordinates: road.coordinates,
        reading,
        tooltip: (
          <RoadTooltip reading={reading}>
            <span className="block">
              {t('tooltip.intensity', { value: Math.round(road.intensity) })}
            </span>
            {road.usualBusy ? (
              <span className="block">
                {t('tooltip.usual', { value: Math.round(road.usualBusy) })}
              </span>
            ) : null}
          </RoadTooltip>
        ),
      };
    }),
    ...(data?.roadSpeeds ?? []).map((road) => {
      const reading = classifyRoadSpeed(road, nowMs);
      return {
        key: speedKey(road),
        coordinates: road.coordinates,
        reading,
        tooltip: (
          <RoadTooltip reading={reading}>
            <span className="block">{t('tooltip.speed', { value: Math.round(road.speed) })}</span>
            <span className="block">
              {t('tooltip.usualSpeed', { value: Math.round(road.usualSpeed) })}
            </span>
          </RoadTooltip>
        ),
      };
    }),
  ].toSorted(
    (first, second) =>
      DRAW_ORDER.indexOf(first.reading.status) - DRAW_ORDER.indexOf(second.reading.status),
  );

  return roads.map(({ key, coordinates, reading, tooltip }) => (
    <Polyline
      key={key}
      positions={linePositions(coordinates)}
      pathOptions={{ ...roadStyle(reading.status, colors, greys), opacity: 0.9 }}
      renderer={renderer}
      ref={(layer) => register(key, layer)}
    >
      {tooltip}
    </Polyline>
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

  return (
    <>
      {showRoads ? (
        <RoadLines
          colors={colors}
          data={data}
          greys={greys}
          nowMs={nowMs}
          register={register}
          renderer={renderers.roads}
        />
      ) : null}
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
