import L from 'leaflet';
import type { CoverageResponse } from '@ksojecki/transport-heat-map-shared';
import { journeyColor } from '../journey';
import { shrinkWhenZoomedOut } from './zoomScaling';
import { arrivalColor, getStopColors, routeColor, STOP_MARKER_MIN_ZOOM } from './routeColor';
import { ROUTE_COLORS, type MarkerPalette } from './routeColors';

export const DEFAULT_CENTER: L.LatLngTuple = [54.389, 18.625];
export const DEFAULT_ZOOM = 11;

export const ROUTE_LINE_WEIGHT = 5;
export const STOP_OUTLINE_WEIGHT = 7;
export const STOP_RADIUS = 5;
const TRANSFER_OUTLINE_WEIGHT = 3;

export interface MapLabels {
  contour: (minutes: number) => string;
  destination: (name: string, minutes: number) => string;
  originStop: (name: string) => string;
}

const PANES = [
  ['contourFillPane', 370],
  ['contourPane', 375],
  ['routesPane', 400],
  ['pointsPane', 450],
  ['stopPointsPane', 451],
] as const;

interface MapKit {
  point: L.Renderer;
  stopPoint: L.Renderer;
  route: L.Renderer;
}

const kits = new WeakMap<L.Map, MapKit>();

function setStopPointsVisibility(map: L.Map) {
  const pane = map.getPane('stopPointsPane')!;
  const update = () => {
    pane.style.display = map.getZoom() >= STOP_MARKER_MIN_ZOOM ? '' : 'none';
  };
  update();
  map.on('zoomend', update);
}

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
  setStopPointsVisibility(map);

  const kit: MapKit = {
    point: L.canvas({ pane: 'pointsPane' }),
    stopPoint: L.canvas({ pane: 'stopPointsPane' }),
    route: L.canvas({ pane: 'routesPane' }),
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

interface Drawing {
  palette: MarkerPalette;
  group: L.FeatureGroup;
  kit: MapKit;
  labels: MapLabels;
  stopColors: Map<string, string>;
  routeLines: L.Polyline[];
  stopMarkers: { marker: L.CircleMarker; baseRadius: number; baseWeight: number }[];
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

function addPoint(
  { group, kit, stopMarkers }: Drawing,
  point: Coordinate,
  options: L.CircleMarkerOptions,
  popupText?: string,
) {
  const marker = L.circleMarker(latLng(point), {
    pane: 'pointsPane',
    renderer: kit.point,
    fillOpacity: 1,
    color: options.fillColor,
    interactive: popupText !== undefined,
    ...options,
  });
  if (options.pane === 'stopPointsPane') {
    stopMarkers.push({ marker, baseRadius: options.radius!, baseWeight: options.weight! });
  }
  group.addLayer(popupText === undefined ? marker : marker.bindPopup(popup(popupText)));
}

function drawOrigin(drawing: Drawing, origin: Coordinate, data: CoverageResponse) {
  const { labels, kit, stopColors } = drawing;
  for (const stop of data.originStops) {
    addLine(drawing, origin, stop, {
      color: ROUTE_COLORS.walk,
      weight: 2,
      opacity: 0.9,
    });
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
    addLine(drawing, leg.from, leg.to, {
      color: ROUTE_COLORS.walk,
      weight: 2,
      opacity: 0.9,
    });
    return;
  }

  if (!markSegment(state.segments[kind], leg)) {
    return;
  }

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

type Contour = CoverageResponse['contours'][number];

function drawContourFill({ group }: Drawing, contour: Contour) {
  const rings = contour.lines.filter((line) => line.length > 2).map((line) => line.map(latLng));
  if (rings.length === 0) {
    return;
  }
  group.addLayer(
    L.polygon(rings, {
      pane: 'contourFillPane',
      stroke: false,
      fillColor: journeyColor((contour.minutes - 5) * 60),
      fillOpacity: 0.8,
      interactive: false,
    }),
  );
}

function drawContourLines({ group, labels, palette }: Drawing, contour: Contour) {
  const style = {
    pane: 'contourPane',
    interactive: true,
    color: palette.outline,
    weight: 5,
    opacity: 0.95,
  };
  for (const line of contour.lines) {
    const coordinates = line.map(latLng);
    if (coordinates.length < 2) {
      continue;
    }
    group.addLayer(L.polyline(coordinates, style));
    group.addLayer(
      L.polyline(coordinates, {
        ...style,
        color: palette.ink,
        weight: 2.5,
      }).bindTooltip(labels.contour(contour.minutes), { sticky: true }),
    );
  }
}

function drawContours(drawing: Drawing, contours: Contour[]) {
  // Contours arrive ascending; draw the largest first so smaller bands paint over it.
  const descending = contours.map((_, index, all) => all[all.length - 1 - index]!);
  descending.forEach((contour) => drawContourFill(drawing, contour));
  descending.forEach((contour) => drawContourLines(drawing, contour));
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
