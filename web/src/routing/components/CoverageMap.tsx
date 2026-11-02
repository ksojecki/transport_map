import 'leaflet/dist/leaflet.css';
import type L from 'leaflet';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import { TARGET_REGION_BOUNDS, type CoverageResponse } from '@ksojecki/transport-heat-map-shared';
import type { AddressPoint } from '../api';
import { ROUTING_NS } from '../i18n';
import {
  createOriginMarker,
  DEFAULT_CENTER,
  DEFAULT_ZOOM,
  drawCoverage,
  getMapKit,
  type MapLabels,
} from '../drawCoverage';

export interface CoverageMapProps {
  /** The result together with the origin it was calculated for. */
  coverage: { data: CoverageResponse; origin: AddressPoint } | null;
  point: AddressPoint | null;
}

const ORIGIN_ZOOM = 15;
const MIN_ZOOM = 9;
const MAX_ZOOM = 17;
const MAX_BOUNDS: L.LatLngBoundsLiteral = [
  [TARGET_REGION_BOUNDS.south, TARGET_REGION_BOUNDS.west],
  [TARGET_REGION_BOUNDS.north, TARGET_REGION_BOUNDS.east],
];

function MapOverlays({ coverage, point }: CoverageMapProps) {
  const map = useMap();
  const { t } = useTranslation(ROUTING_NS);

  useEffect(() => {
    getMapKit(map);
  }, [map]);

  useEffect(() => {
    if (point) {
      map.setView([point.latitude, point.longitude], ORIGIN_ZOOM);
    }
  }, [map, point]);

  useEffect(() => {
    if (!point) {
      return undefined;
    }
    const marker = createOriginMarker(
      map,
      point,
      t('address.markerPopup', { address: point.address }),
    );
    marker.addTo(map);
    return () => {
      marker.remove();
    };
  }, [map, point, t]);

  useEffect(() => {
    if (!coverage) {
      return undefined;
    }

    const labels: MapLabels = {
      contour: (minutes) => t('map.contour', { minutes }),
      destination: (name, minutes) => t('map.destination', { name, minutes }),
      originStop: (name) => t('map.originStop', { name }),
    };
    const group = drawCoverage(map, coverage.origin, coverage.data, labels).addTo(map);
    const bounds = group.getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, { maxZoom: ORIGIN_ZOOM, padding: [32, 32] });
    }
    return () => {
      group.remove();
    };
  }, [coverage, map, t]);

  return null;
}

export function CoverageMap({ coverage, point }: CoverageMapProps) {
  const { t } = useTranslation(ROUTING_NS);

  return (
    <MapContainer
      aria-label={t('map.aria')}
      center={DEFAULT_CENTER}
      maxBounds={MAX_BOUNDS}
      maxBoundsViscosity={1}
      maxZoom={MAX_ZOOM}
      minZoom={MIN_ZOOM}
      className="isolate size-full min-h-[28rem] rounded-box"
      preferCanvas
      zoom={DEFAULT_ZOOM}
    >
      <TileLayer
        attribution={t('map.attribution')}
        className="grayscale brightness-80"
        maxZoom={MAX_ZOOM}
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapOverlays coverage={coverage} point={point} />
    </MapContainer>
  );
}
