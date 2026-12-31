import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useMap, useMapEvents } from 'react-leaflet';
import type { CoverageResponse } from '@ksojecki/transport-heat-map-shared';
import type { AddressPoint } from '../api';
import { MAP_NS } from '../i18n';
import { createOriginMarker, drawCoverage, getMapKit, type MapLabels } from '../draw/drawCoverage';
import { MARKER_PALETTES } from '../draw/routeColors';
import {
  ROUTE_LINE_PANES,
  routeLinesVisible,
  STOP_PANES,
  stopsVisible,
  type RouteLinesMode,
} from '../draw/routeLinesMode';
import { useDarkScheme } from '../hooks/useDarkScheme';
import { CoverageMapFrame } from './CoverageMapFrame';

export interface CoverageMapProps {
  /** The result together with the origin it was calculated for. */
  coverage: { data: CoverageResponse; origin: AddressPoint } | null;
  point: AddressPoint | null;
  routeLines: RouteLinesMode;
}

const ORIGIN_ZOOM = 15;

/** Shows or hides the route line and stop panes from the zoom level and the user's choice. */
function RouteLinesVisibility({ mode }: { mode: RouteLinesMode }) {
  const map = useMap();
  const apply = () => {
    getMapKit(map);
    const zoom = map.getZoom();
    const setDisplay = (names: readonly string[], visible: boolean) =>
      names.forEach((name) => {
        map.getPane(name)!.style.display = visible ? '' : 'none';
      });
    setDisplay(ROUTE_LINE_PANES, routeLinesVisible(mode, zoom));
    setDisplay(STOP_PANES, stopsVisible(mode, zoom));
  };

  useEffect(apply);
  useMapEvents({ zoomend: apply });

  return null;
}

function MapOverlays({
  coverage,
  point,
  dark,
}: Omit<CoverageMapProps, 'routeLines'> & { dark: boolean }) {
  const map = useMap();
  const palette = dark ? MARKER_PALETTES.dark : MARKER_PALETTES.light;
  const { t } = useTranslation(MAP_NS);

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
      palette,
    );
    marker.addTo(map);
    return () => {
      marker.remove();
    };
  }, [map, point, t, palette]);

  useEffect(() => {
    if (!coverage) {
      return undefined;
    }

    const labels: MapLabels = {
      contour: (minutes) => t('map.contour', { minutes }),
      destination: (name, minutes) => t('map.destination', { name, minutes }),
      originStop: (name) => t('map.originStop', { name }),
    };
    const group = drawCoverage(map, coverage.origin, coverage.data, labels, palette).addTo(map);
    const bounds = group.getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds, { maxZoom: ORIGIN_ZOOM, padding: [32, 32] });
    }
    return () => {
      group.remove();
    };
  }, [coverage, map, t, palette]);

  return null;
}

export function CoverageMap({ coverage, point, routeLines }: CoverageMapProps) {
  const { t } = useTranslation(MAP_NS);
  const dark = useDarkScheme();

  return (
    <CoverageMapFrame ariaLabel={t('map.aria')} dark={dark}>
      <RouteLinesVisibility mode={routeLines} />
      <MapOverlays coverage={coverage} dark={dark} point={point} />
    </CoverageMapFrame>
  );
}
