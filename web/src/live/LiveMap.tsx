import L from 'leaflet';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleMarker, Polyline, useMap } from 'react-leaflet';
import type { LiveTrafficResponse } from '@ksojecki/transport-heat-map-shared';
import { CoverageMapFrame } from '../map/components/CoverageMapFrame';
import { ROUTE_CASING_EXTRA } from '../map/draw/routeColor';
import { edgeColor, MARKER_PALETTES, type MarkerPalette } from '../map/draw/routeColors';
import { useDarkScheme } from '../map/hooks/useDarkScheme';
import { LIVE_NS } from './i18n';
import { DelayTooltip, IntensityDetail, RoadTooltip, SpeedDetail } from './LiveTooltips';
import {
  delayLevel,
  delayRadius,
  LIVE_LEVELS,
  liveGreyColors,
  liveScaleColors,
  pairRoadLines,
  type LiveDelay,
  type LiveLevel,
  type LiveRoad,
  type LiveRoadSpeed,
  type RoadReading,
  type RoadStatus,
} from './liveClassification';

const CASINGS_PANE = 'liveCasingsPane';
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

/** Casings, roads and delays in their own SVG panes, so casings always sit under roads and delays on top. */
function createLiveRenderers(map: L.Map) {
  const casingsPane = map.getPane(CASINGS_PANE) ?? map.createPane(CASINGS_PANE);
  casingsPane.style.zIndex = '410';
  const roadsPane = map.getPane(ROADS_PANE) ?? map.createPane(ROADS_PANE);
  roadsPane.style.zIndex = '420';
  const delaysPane = map.getPane(DELAYS_PANE) ?? map.createPane(DELAYS_PANE);
  delaysPane.style.zIndex = '460';
  return {
    casings: L.svg({ pane: CASINGS_PANE }),
    roads: L.svg({ pane: ROADS_PANE }),
    delays: L.svg({ pane: DELAYS_PANE }),
  };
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
  levelWeightBonus: number,
) {
  if (status === 'outdated') {
    return { color: greys.outdated, weight: 2, dashArray: '6 6' };
  }
  if (status === 'noBaseline') {
    return { color: greys.neutral, weight: 3, dashArray: undefined };
  }
  return {
    color: colors[status],
    weight: LEVEL_WEIGHT[status] + levelWeightBonus,
    dashArray: undefined,
  };
}

function linePositions(coordinates: LiveRoad['coordinates']): [number, number][] {
  return coordinates.map(([longitude, latitude]): [number, number] => [latitude, longitude]);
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
  palette,
  renderer,
  register,
}: {
  delays: LiveDelay[];
  colors: Record<LiveLevel, string>;
  dark: boolean;
  palette: MarkerPalette;
  renderer: L.Renderer;
  register: (key: string, layer: L.Layer | null) => void;
}) {
  return delays.map((delay) => (
    <CircleMarker
      key={delayKey(delay)}
      center={[delay.latitude, delay.longitude]}
      radius={delayRadius(delay.tripCount)}
      pathOptions={{
        color: palette.outline,
        weight: 2,
        fillColor: colors[delayLevel(delay.medianDelaySec)],
        // Single-vehicle cells stay readable without reading as a hot area.
        fillOpacity: delay.tripCount === 1 ? (dark ? 0.5 : 0.75) : 1,
      }}
      renderer={renderer}
      ref={(layer) => register(delayKey(delay), layer)}
    >
      <DelayTooltip delay={delay} />
    </CircleMarker>
  ));
}

interface RoadItem {
  key: string;
  coordinates: LiveRoad['coordinates'];
  reading: RoadReading;
  tooltip: ReactNode;
}

/** One line per segment, hottest drawn last so they stay on top. */
function roadItems(data: LiveTrafficResponse | undefined, nowMs: number): RoadItem[] {
  return pairRoadLines(data?.roads ?? [], data?.roadSpeeds ?? [], nowMs)
    .map((line): RoadItem => {
      if (line.kind === 'speed') {
        const tooltip = (
          <RoadTooltip reading={line.reading}>
            <SpeedDetail road={line.speed} />
          </RoadTooltip>
        );
        return {
          key: speedKey(line.speed),
          coordinates: line.speed.coordinates,
          reading: line.reading,
          tooltip,
        };
      }
      const tooltip = (
        <RoadTooltip reading={line.reading}>
          <IntensityDetail road={line.road} />
          {line.speed ? <SpeedDetail road={line.speed} /> : null}
        </RoadTooltip>
      );
      return {
        key: roadKey(line.road),
        coordinates: line.road.coordinates,
        reading: line.reading,
        tooltip,
      };
    })
    .toSorted(
      (first, second) =>
        DRAW_ORDER.indexOf(first.reading.status) - DRAW_ORDER.indexOf(second.reading.status),
    );
}

/** Light basemap only: a darker casing under each level road keeps pale lines and crossings readable. */
function RoadCasings({
  roads,
  colors,
  greys,
  palette,
  renderer,
}: {
  roads: RoadItem[];
  colors: Record<LiveLevel, string>;
  greys: { neutral: string; outdated: string };
  palette: MarkerPalette;
  renderer: L.Renderer;
}) {
  return roads
    .filter(({ reading }) => reading.status !== 'outdated' && reading.status !== 'noBaseline')
    .map(({ key, coordinates, reading }) => {
      const style = roadStyle(reading.status, colors, greys, 1);
      return (
        <Polyline
          key={`casing:${key}`}
          positions={linePositions(coordinates)}
          pathOptions={{
            color: edgeColor(style.color, palette),
            weight: style.weight + ROUTE_CASING_EXTRA,
            opacity: 1,
            interactive: false,
          }}
          renderer={renderer}
        />
      );
    });
}

/** Intensity and speed roads share one pane; casings sit in their own pane below them. */
function RoadLines({
  data,
  nowMs,
  colors,
  greys,
  dark,
  palette,
  casingRenderer,
  renderer,
  register,
}: {
  data: LiveTrafficResponse | undefined;
  nowMs: number;
  colors: Record<LiveLevel, string>;
  greys: { neutral: string; outdated: string };
  dark: boolean;
  palette: MarkerPalette;
  casingRenderer: L.Renderer;
  renderer: L.Renderer;
  register: (key: string, layer: L.Layer | null) => void;
}) {
  const roads = roadItems(data, nowMs);
  return (
    <>
      {dark ? null : (
        <RoadCasings
          colors={colors}
          greys={greys}
          palette={palette}
          renderer={casingRenderer}
          roads={roads}
        />
      )}
      {roads.map(({ key, coordinates, reading, tooltip }) => (
        <Polyline
          key={key}
          positions={linePositions(coordinates)}
          pathOptions={{
            ...roadStyle(reading.status, colors, greys, dark ? 0 : 1),
            opacity: dark ? 0.9 : 1,
          }}
          renderer={renderer}
          ref={(layer) => register(key, layer)}
        >
          {tooltip}
        </Polyline>
      ))}
    </>
  );
}

function LiveLayers({ data, nowMs, showRoads, showDelays, focus, dark }: LiveLayersProps) {
  const map = useMap();
  const layers = useRef(new Map<string, L.Layer>());
  const renderers = useMemo(() => createLiveRenderers(map), [map]);
  const colors = liveScaleColors(dark);
  const greys = liveGreyColors(dark);
  const palette = dark ? MARKER_PALETTES.dark : MARKER_PALETTES.light;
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
          casingRenderer={renderers.casings}
          dark={dark}
          greys={greys}
          nowMs={nowMs}
          palette={palette}
          register={register}
          renderer={renderers.roads}
        />
      ) : null}
      {showDelays ? (
        <DelayMarkers
          colors={colors}
          dark={dark}
          delays={data?.delays ?? []}
          palette={palette}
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
