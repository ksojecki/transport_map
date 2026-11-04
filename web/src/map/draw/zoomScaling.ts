import type L from 'leaflet';
import type { StopMarker } from './drawCoverage';
import { ROUTE_CASING_EXTRA, routeLineWeight, stopScale } from './routeColor';

interface ZoomScaled {
  group: L.FeatureGroup;
  routeLines: L.Polyline[];
  routeCasings: L.Polyline[];
  stopMarkers: StopMarker[];
}

/** Thins route lines and shrinks stop circles as the map zooms out. */
export function shrinkWhenZoomedOut(
  map: L.Map,
  { group, routeLines, routeCasings, stopMarkers }: ZoomScaled,
) {
  const update = () => {
    const zoom = map.getZoom();
    const weight = routeLineWeight(zoom);
    routeLines.forEach((line) => line.setStyle({ weight }));
    routeCasings.forEach((line) => line.setStyle({ weight: weight + ROUTE_CASING_EXTRA }));
    stopMarkers.forEach(({ marker, casing, baseRadius, baseWeight }) => {
      const scale = stopScale(zoom, baseRadius, baseWeight);
      marker.setRadius(baseRadius * scale);
      marker.setStyle({ weight: baseWeight * scale });
      casing?.setRadius(baseRadius * scale);
      casing?.setStyle({ weight: baseWeight * scale + ROUTE_CASING_EXTRA });
    });
  };
  update();
  map.on('zoomend', update);
  group.on('remove', () => map.off('zoomend', update));
}
