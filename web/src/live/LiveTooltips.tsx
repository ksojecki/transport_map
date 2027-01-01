import { useTranslation } from 'react-i18next';
import { Tooltip } from 'react-leaflet';
import type { ReactNode } from 'react';
import { LIVE_NS } from './i18n';
import type { LiveDelay, LiveRoad, LiveRoadSpeed, RoadReading } from './liveClassification';

/** Status and age of the drawn road line: intensity, or speed when no usable intensity exists. */
export function RoadTooltip({ reading, children }: { reading: RoadReading; children: ReactNode }) {
  const { t } = useTranslation(LIVE_NS);
  const { status, ageMinutes } = reading;
  let statusText: string;
  if (status === 'outdated') {
    statusText = t('tooltip.outdated');
  } else if (status === 'noBaseline') {
    statusText = t('tooltip.noBaseline');
  } else {
    statusText = t('tooltip.level', { level: t(`legend.levels.${status}`) });
  }
  return (
    <Tooltip>
      <span className="block font-medium">{statusText}</span>
      {children}
      <span className="block">{t('tooltip.age', { minutes: ageMinutes })}</span>
    </Tooltip>
  );
}

export function DelayTooltip({ delay }: { delay: LiveDelay }) {
  const { t } = useTranslation(LIVE_NS);
  return (
    <Tooltip>
      <span className="block font-medium">{t('tooltip.stop', { name: delay.stopName })}</span>
      <span className="block">
        {t('tooltip.median', { minutes: Math.round(delay.medianDelaySec / 60) })}
      </span>
      <span className="block">{t('tooltip.trips', { count: delay.tripCount })}</span>
    </Tooltip>
  );
}

export function IntensityDetail({ road }: { road: LiveRoad }) {
  const { t } = useTranslation(LIVE_NS);
  return (
    <>
      <span className="block">{t('tooltip.intensity', { value: Math.round(road.intensity) })}</span>
      {road.usualBusy ? (
        <span className="block">{t('tooltip.usual', { value: Math.round(road.usualBusy) })}</span>
      ) : null}
    </>
  );
}

export function SpeedDetail({ road }: { road: LiveRoadSpeed }) {
  const { t } = useTranslation(LIVE_NS);
  return (
    <>
      <span className="block">{t('tooltip.speed', { value: Math.round(road.speed) })}</span>
      <span className="block">
        {t('tooltip.usualSpeed', { value: Math.round(road.usualSpeed) })}
      </span>
    </>
  );
}
