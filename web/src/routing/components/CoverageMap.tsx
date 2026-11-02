import 'leaflet/dist/leaflet.css';
import type L from 'leaflet';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { MapContainer, useMap } from 'react-leaflet';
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
import { createBasemapLayer } from '../basemapLayer';

export interface CoverageMapProps {
  /** The result together with the origin it was calculated for. */
  coverage: { data: CoverageResponse; origin: AddressPoint } | null;
  point: AddressPoint | null;
}

const ORIGIN_ZOOM = 15;
const MIN_ZOOM = 10;
const MAX_ZOOM = 15;
const MAX_BOUNDS: L.LatLngBoundsLiteral = [
  [TARGET_REGION_BOUNDS.south, TARGET_REGION_BOUNDS.west],
  [TARGET_REGION_BOUNDS.north, TARGET_REGION_BOUNDS.east],
];

/**
 * The most zoomed-out view is a fixed overview of the network: it cannot be dragged and returns to
 * the default centre. While a result is shown the centre stays where the result was fitted.
 */
function LockAtMinZoom({ recenter }: { recenter: boolean }) {
  const map = useMap();

  useEffect(() => {
    const sync = () => {
      if (map.getZoom() > map.getMinZoom()) {
        map.dragging.enable();
        map.keyboard.enable();
        return;
      }
      map.dragging.disable();
      map.keyboard.disable();
      if (recenter) {
        map.setView(DEFAULT_CENTER, map.getZoom(), { animate: false });
      }
    };
    sync();
    map.on('zoomend', sync);
    return () => {
      map.off('zoomend', sync);
    };
  }, [map, recenter]);

  return null;
}

function Basemap() {
  const map = useMap();
  const { t } = useTranslation(ROUTING_NS);

  useEffect(() => {
    const layer = createBasemapLayer({ attribution: t('map.attribution'), maxZoom: MAX_ZOOM });
    layer.addTo(map);
    return () => {
      layer.remove();
    };
  }, [map, t]);

  return null;
}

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
      <LockAtMinZoom recenter={!coverage} />
      <Basemap />
      <MapOverlays coverage={coverage} point={point} />
    </MapContainer>
  );
}
