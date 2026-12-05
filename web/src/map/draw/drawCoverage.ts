import L from 'leaflet';
import type { CoverageResponse } from '@ksojecki/transport-heat-map-shared';
import { drawContours } from './drawContours';
import { shrinkWhenZoomedOut } from './zoomScaling';
import { arrivalColor, getStopColors, ROUTE_CASING_EXTRA, routeColor } from './routeColor';
import { ROUTE_COLORS, type MarkerPalette } from './routeColors';

export const DEFAULT_CENTER: L.LatLngTuple = [54.389, 18.625];
export const DEFAULT_ZOOM = 11;

export const ROUTE_LINE_WEIGHT = 5;
export const STOP_OUTLINE_WEIGHT = 7;
export const STOP_RADIUS = 5;
const TRANSFER_OUTLINE_WEIGHT = 3;
const WALK_LINE_WEIGHT = 2;

export interface MapLabels {
  contour: (minutes: number) => string;
  destination: (name: string, minutes: number) => string;
  originStop: (name: string) => string;
}

const PANES = [
  ['contourFillPane', 370],
  ['contourPane', 375],
  ['routeCasingPane', 399],
  ['routesPane', 400],
  ['stopCasingPane', 449],
  ['stopPointsPane', 451],
  // Holds the origin marker, which stays above everything else.
  ['pointsPane', 452],
] as const;

interface MapKit {
  point: L.Renderer;
  stopPoint: L.Renderer;
  route: L.Renderer;
  casing: L.Renderer;
  stopCasing: L.Renderer;
}

const kits = new WeakMap<L.Map, MapKit>();

/** Creates the stacking panes and shared renderers once per map. */
export function getMapKit(map: L.Map): MapKit {
  const existing = kits.get(map);
  if (existing) {
    return existing;
  }

  for (const [name, zIndex] of PANES) {
    map.createPane(name).style.zIndex = String(zIndex);
  }
  map.getPane('contourFillPane')!.style.opacity = '0.6';

  const kit: MapKit = {
    point: L.canvas({ pane: 'pointsPane' }),
    stopPoint: L.canvas({ pane: 'stopPointsPane' }),
    route: L.canvas({ pane: 'routesPane' }),
    casing: L.canvas({ pane: 'routeCasingPane' }),
    stopCasing: L.canvas({ pane: 'stopCasingPane' }),
  };
  kits.set(map, kit);
  return kit;
}

function popup(text: string): HTMLElement {
  const node = document.createElement('div');
  node.textContent = text;
  return node;
}

type Coordinate = { latitude: number; longitude: number };
const latLng = ({ latitude, longitude }: Coordinate): L.LatLngTuple => [latitude, longitude];

export function createOriginMarker(
  map: L.Map,
  point: Coordinate,
  popupText: string,
  palette: MarkerPalette,
) {
  return L.circleMarker(latLng(point), {
    pane: 'pointsPane',
    renderer: getMapKit(map).point,
    radius: 9,
    color: palette.outline,
    weight: 3,
    fillColor: palette.ink,
    fillOpacity: 1,
  }).bindPopup(popup(popupText));
}

type Destination = CoverageResponse['destinations'][number];
type Leg = Destination['path'][number];

export interface StopMarker {
  marker: L.CircleMarker;
  casing?: L.CircleMarker;
  baseRadius: number;
  baseWeight: number;
}

interface Drawing {
  palette: MarkerPalette;
  group: L.FeatureGroup;
  kit: MapKit;
  labels: MapLabels;
  stopColors: Map<string, string>;
  routeLines: L.Polyline[];
  routeCasings: L.Polyline[];
  stopMarkers: StopMarker[];
}

interface DrawnState {
  segments: { direct: Set<string>; transfer: Set<string> };
  transferStops: Set<string>;
  transferStopsById: Map<string, Coordinate & { id: string; name: string }>;
}

function addLine(
  { group, kit }: Drawing,
  from: Coordinate,
  to: Coordinate,
  options: L.PolylineOptions,
) {
  const line = L.polyline([latLng(from), latLng(to)], {
    pane: 'routesPane',
    renderer: kit.route,
    interactive: false,
    ...options,
  });
  group.addLayer(line);
  return line;
}

function addCasing(drawing: Drawing, from: Coordinate, to: Coordinate, lineWeight: number) {
  return addLine(drawing, from, to, {
    pane: 'routeCasingPane',
    renderer: drawing.kit.casing,
    color: drawing.palette.outline,
    weight: lineWeight + ROUTE_CASING_EXTRA,
    opacity: 0.85,
  });
}

function addWalkLine(drawing: Drawing, from: Coordinate, to: Coordinate) {
  addCasing(drawing, from, to, WALK_LINE_WEIGHT);
  addLine(drawing, from, to, { color: ROUTE_COLORS.walk, weight: WALK_LINE_WEIGHT, opacity: 0.9 });
}

function addPoint(
  drawing: Drawing,
  point: Coordinate,
  options: L.CircleMarkerOptions,
  popupText?: string,
) {
  const { group, kit, stopMarkers } = drawing;
  const marker = L.circleMarker(latLng(point), {
    pane: 'pointsPane',
    renderer: kit.point,
    fillOpacity: 1,
    color: options.fillColor,
    interactive: popupText !== undefined,
    ...options,
  });
  if (options.pane === 'stopPointsPane') {
    // Transfer stops pass their own outline colour and are already ringed.
    const casing =
      options.color === undefined
        ? L.circleMarker(latLng(point), {
            pane: 'stopCasingPane',
            renderer: kit.stopCasing,
            interactive: false,
            fill: false,
            color: drawing.palette.outline,
            opacity: 0.85,
          })
        : undefined;
    if (casing) {
      group.addLayer(casing);
    }
    stopMarkers.push({ marker, casing, baseRadius: options.radius!, baseWeight: options.weight! });
  }
  group.addLayer(popupText === undefined ? marker : marker.bindPopup(popup(popupText)));
}

function drawOrigin(drawing: Drawing, origin: Coordinate, data: CoverageResponse) {
  const { labels, kit, stopColors } = drawing;
  for (const stop of data.originStops) {
    addWalkLine(drawing, origin, stop);
    addPoint(
      drawing,
      stop,
      {
        pane: 'stopPointsPane',
        renderer: kit.stopPoint,
        radius: STOP_RADIUS,
        weight: STOP_OUTLINE_WEIGHT,
        fillColor: stopColors.get(stop.id) ?? drawing.palette.ink,
      },
      labels.originStop(stop.name),
    );
  }
}

function drawTransferStop(
  drawing: Drawing,
  state: DrawnState,
  stop: Coordinate & { id: string; name: string },
) {
  if (state.transferStops.has(stop.id)) {
    return;
  }
  state.transferStops.add(stop.id);
  addPoint(drawing, stop, {
    pane: 'stopPointsPane',
    renderer: drawing.kit.stopPoint,
    // White ring; the radius keeps the outer size equal to regular stops.
    radius: STOP_RADIUS + (STOP_OUTLINE_WEIGHT - TRANSFER_OUTLINE_WEIGHT) / 2,
    color: drawing.palette.outline,
    weight: TRANSFER_OUTLINE_WEIGHT,
    fillColor: drawing.stopColors.get(stop.id) ?? drawing.palette.ink,
  });
}

/** Returns false when the same trip segment was already drawn. */
function markSegment(segments: Set<string>, leg: Extract<Leg, { tripId: string }>) {
  const key = `${leg.provider}:${leg.tripId}:${leg.fromStopId}|${leg.toStopId}`;
  const isNew = !segments.has(key);
  segments.add(key);
  return isNew;
}

function drawLeg(drawing: Drawing, state: DrawnState, kind: 'direct' | 'transfer', leg: Leg) {
  if (leg.kind === 'transfer_walk') {
    addWalkLine(drawing, leg.from, leg.to);
    return;
  }

  if (!markSegment(state.segments[kind], leg)) {
    return;
  }

  drawing.routeCasings.push(addCasing(drawing, leg.from, leg.to, ROUTE_LINE_WEIGHT));
  drawing.routeLines.push(
    addLine(drawing, leg.from, leg.to, {
      color: routeColor(leg.routeType),
      weight: ROUTE_LINE_WEIGHT,
      opacity: 0.9,
    }),
  );

  const transferStop = kind === 'direct' ? undefined : state.transferStopsById.get(leg.toStopId);
  if (transferStop) {
    drawTransferStop(drawing, state, transferStop);
  }
}

function drawDestination(drawing: Drawing, state: DrawnState, destination: Destination) {
  const { stop, journey, path } = destination;
  for (const leg of path) {
    drawLeg(drawing, state, journey.kind, leg);
  }

  const text = drawing.labels.destination(stop.name, Math.round(journey.durationSeconds / 60));
  addPoint(
    drawing,
    stop,
    {
      pane: 'stopPointsPane',
      renderer: drawing.kit.stopPoint,
      radius: STOP_RADIUS,
      weight: STOP_OUTLINE_WEIGHT,
      fillColor: arrivalColor(path) ?? drawing.stopColors.get(stop.id) ?? drawing.palette.ink,
    },
    text,
  );
}

/** Builds every coverage overlay into one layer group, in the original drawing order. */
export function drawCoverage(
  map: L.Map,
  origin: Coordinate,
  data: CoverageResponse,
  labels: MapLabels,
  palette: MarkerPalette,
): L.FeatureGroup {
  const drawing: Drawing = {
    palette,
    group: L.featureGroup(),
    kit: getMapKit(map),
    labels,
    stopColors: getStopColors(data.destinations),
    routeLines: [],
    routeCasings: [],
    stopMarkers: [],
  };
  const state: DrawnState = {
    segments: { direct: new Set(), transfer: new Set() },
    transferStops: new Set(),
    transferStopsById: new Map(
      data.destinations.flatMap((item) => item.transferStops).map((stop) => [stop.id, stop]),
    ),
  };

  drawOrigin(drawing, origin, data);
  for (const destination of data.destinations.map((_, index, all) => all[all.length - 1 - index])) {
    drawDestination(drawing, state, destination);
  }
  drawContours(drawing, data.contours);
  shrinkWhenZoomedOut(map, drawing);

  return drawing.group;
}
