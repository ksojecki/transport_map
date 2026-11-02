import type L from 'leaflet';
import { routeLineWeight, stopScale } from './routeColor';

interface ZoomScaled {
  group: L.FeatureGroup;
  routeLines: L.Polyline[];
  stopMarkers: { marker: L.CircleMarker; baseRadius: number; baseWeight: number }[];
}

/** Thins route lines and shrinks stop circles as the map zooms out. */
export function shrinkWhenZoomedOut(map: L.Map, { group, routeLines, stopMarkers }: ZoomScaled) {
  const update = () => {
    const zoom = map.getZoom();
    const weight = routeLineWeight(zoom);
    routeLines.forEach((line) => line.setStyle({ weight }));
    stopMarkers.forEach(({ marker, baseRadius, baseWeight }) => {
      const scale = stopScale(zoom, baseRadius, baseWeight);
      marker.setRadius(baseRadius * scale);
      marker.setStyle({ weight: baseWeight * scale });
    });
  };
  update();
  map.on('zoomend', update);
  group.on('remove', () => map.off('zoomend', update));
}
