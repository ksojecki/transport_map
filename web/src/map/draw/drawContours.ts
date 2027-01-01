import L from 'leaflet';
import type { CoverageResponse } from '@ksojecki/transport-heat-map-shared';
import { journeyColor } from '../journey';
import { edgeColor, type MarkerPalette } from './routeColors';

interface ContourTarget {
  group: L.FeatureGroup;
  labels: { contour: (minutes: number) => string };
  palette: MarkerPalette;
}

const latLng = ({
  latitude,
  longitude,
}: {
  latitude: number;
  longitude: number;
}): L.LatLngTuple => [latitude, longitude];

type Contour = CoverageResponse['contours'][number];

function drawContourFill({ group }: ContourTarget, contour: Contour) {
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

function drawContourLines({ group, labels, palette }: ContourTarget, contour: Contour) {
  // Opaque version of the translucent fill colour.
  const style = {
    pane: 'contourPane',
    interactive: true,
    color: edgeColor(journeyColor((contour.minutes - 5) * 60), palette),
    weight: 3,
    opacity: 1,
  };
  for (const line of contour.lines) {
    const coordinates = line.map(latLng);
    if (coordinates.length < 2) {
      continue;
    }
    group.addLayer(
      L.polyline(coordinates, style).bindTooltip(labels.contour(contour.minutes), { sticky: true }),
    );
  }
}

export function drawContours(drawing: ContourTarget, contours: Contour[]) {
  // Contours arrive ascending; draw the largest first so smaller bands paint over it.
  const descending = contours.map((_, index, all) => all[all.length - 1 - index]!);
  descending.forEach((contour) => drawContourFill(drawing, contour));
  descending.forEach((contour) => drawContourLines(drawing, contour));
}
