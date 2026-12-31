import 'leaflet/dist/leaflet.css';
import type L from 'leaflet';
import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { MapContainer, useMap } from 'react-leaflet';
import { MAP_BOUNDS, MAP_MIN_ZOOM } from '@ksojecki/transport-heat-map-shared';
import { createBasemapLayer } from '../draw/basemapLayer';
import { DEFAULT_CENTER, DEFAULT_ZOOM } from '../draw/drawCoverage';

const FRAME_MAX_ZOOM = 15;
const MAX_BOUNDS: L.LatLngBoundsLiteral = [
  [MAP_BOUNDS.south, MAP_BOUNDS.west],
  [MAP_BOUNDS.north, MAP_BOUNDS.east],
];

/** Leaflet measures its container once; tell it when the layout (e.g. the phone sheet) resizes it. */
function ResizeSync() {
  const map = useMap();

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);

  return null;
}

function Basemap({ dark }: { dark: boolean }) {
  const map = useMap();

  useEffect(() => {
    const layer = createBasemapLayer({ maxZoom: FRAME_MAX_ZOOM, dark });
    layer.addTo(map);
    return () => {
      layer.remove();
    };
  }, [map, dark]);

  return null;
}

/** The Pomeranian map frame shared by the route map and the live traffic map: basemap, bounds and resize handling. */
export function CoverageMapFrame({
  ariaLabel,
  dark,
  children,
}: {
  ariaLabel: string;
  dark: boolean;
  children?: ReactNode;
}) {
  return (
    <MapContainer
      aria-label={ariaLabel}
      attributionControl={false}
      center={DEFAULT_CENTER}
      maxBounds={MAX_BOUNDS}
      maxBoundsViscosity={1}
      maxZoom={FRAME_MAX_ZOOM}
      minZoom={MAP_MIN_ZOOM}
      className="isolate size-full min-h-[28rem] lg:rounded-box"
      preferCanvas
      zoom={DEFAULT_ZOOM}
    >
      <Basemap dark={dark} />
      <ResizeSync />
      {children}
    </MapContainer>
  );
}
