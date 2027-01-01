import { useTranslation } from 'react-i18next';
import { Button } from '@ksojecki/purpose-ui/actions';
import { Alert } from '@ksojecki/purpose-ui/feedback';
import { Checkbox } from '@ksojecki/purpose-ui/forms';
import { Card } from '@ksojecki/purpose-ui/layout';
import { Link } from '@ksojecki/purpose-ui/navigation';
import { Heading, Paragraph } from '@ksojecki/purpose-ui/typography';
import type { LiveTrafficResponse } from '@ksojecki/transport-heat-map-shared';
import { dataSourceLinks } from '../projectConfig';
import type { LiveFocus } from './LiveMap';
import { delayKey, roadKey } from './LiveMap';
import { LIVE_NS } from './i18n';
import {
  delayLevel,
  LIVE_LEVELS,
  liveGreyColors,
  liveScaleColors,
  rankFreshRoads,
  rankHottestDelays,
  type LiveDelay,
  type LiveLevel,
  type LiveRoad,
} from './liveClassification';

const TRISTAR_URL = 'https://zdiz.gdynia.pl/';
const ITEM_CLASS =
  'btn btn-ghost btn-sm h-auto w-full justify-start py-1 text-left font-normal whitespace-normal';

function sourceUrl(label: string): string {
  return dataSourceLinks.find((link) => link.label === label)?.to ?? '';
}

/** Live data sources, listed after the map credits in the same style. */
export function LiveCredits() {
  const { t } = useTranslation(LIVE_NS);
  return (
    <p className="text-base-content/60">
      {t('credits.lead')}{' '}
      <Link rel="noreferrer" target="_blank" to={TRISTAR_URL}>
        {t('credits.tristar')}
      </Link>
      {' · '}
      <Link rel="noreferrer" target="_blank" to={sourceUrl('ZTM Gdańsk')}>
        ZTM Gdańsk
      </Link>
      {', '}
      <Link rel="noreferrer" target="_blank" to={sourceUrl('ZKM Gdynia')}>
        ZKM Gdynia
      </Link>{' '}
      {t('credits.delaysSuffix')}
    </p>
  );
}

function Swatch({ className, color }: { className: string; color: string }) {
  return <i aria-hidden="true" className={className} style={{ backgroundColor: color }} />;
}

function Legend({ dark }: { dark: boolean }) {
  const { t } = useTranslation(LIVE_NS);
  const colors = liveScaleColors(dark);
  const greys = liveGreyColors(dark);
  return (
    <section aria-label={t('legend.aria')} className="grid gap-2 text-sm">
      <p className="font-medium">{t('legend.roads')}</p>
      <ul className="grid gap-1">
        {LIVE_LEVELS.map((level: LiveLevel) => (
          <li key={level} className="flex items-center gap-2">
            <Swatch className="inline-block h-2 w-7 shrink-0 rounded-full" color={colors[level]} />
            <span>{t(`legend.levels.${level}`)}</span>
          </li>
        ))}
        <li className="flex items-center gap-2">
          <Swatch className="inline-block h-0.5 w-7 shrink-0" color={greys.neutral} />
          <span>{t('legend.noBaseline')}</span>
        </li>
        <li className="flex items-center gap-2">
          <i
            aria-hidden="true"
            className="inline-block w-7 shrink-0 border-t-2 border-dashed"
            style={{ borderColor: greys.outdated }}
          />
          <span>{t('legend.outdated')}</span>
        </li>
      </ul>
      <p className="font-medium">{t('legend.delays')}</p>
      <ul className="grid gap-1">
        {LIVE_LEVELS.map((level: LiveLevel) => (
          <li key={level} className="flex items-center gap-2">
            <Swatch
              className="inline-block size-3.5 shrink-0 rounded-full border-2 border-base-content"
              color={colors[level]}
            />
            <span>{t(`legend.delayBands.${level}`)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

type LiveData = Pick<LiveTrafficResponse, 'roads' | 'roadSpeeds' | 'delays'>;

interface PanelRankingProps {
  dark: boolean;
  onFocus: (focus: LiveFocus) => void;
}

function DelayRanking({ delays, dark, onFocus }: PanelRankingProps & { delays: LiveDelay[] }) {
  const { t } = useTranslation(LIVE_NS);
  const colors = liveScaleColors(dark);
  return (
    <div className="grid gap-1">
      <p className="text-sm font-medium">{t('hottest.delays')}</p>
      <ul className="grid gap-1">
        {delays.map((delay) => {
          const level = delayLevel(delay.medianDelaySec);
          return (
            <li key={delayKey(delay)}>
              <button
                className={ITEM_CLASS}
                onClick={() =>
                  onFocus({
                    key: delayKey(delay),
                    latitude: delay.latitude,
                    longitude: delay.longitude,
                  })
                }
                type="button"
              >
                <Swatch
                  className="inline-block size-3 shrink-0 rounded-full border-2 border-base-content"
                  color={colors[level]}
                />
                {t('hottest.delayLabel', {
                  name: delay.stopName,
                  minutes: Math.round(delay.medianDelaySec / 60),
                  level: t(`legend.levels.${level}`),
                })}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RoadRanking({
  roads,
  nowMs,
  dark,
  onFocus,
}: PanelRankingProps & { roads: LiveRoad[]; nowMs: number }) {
  const { t } = useTranslation(LIVE_NS);
  const colors = liveScaleColors(dark);
  return (
    <div className="grid gap-1">
      <p className="text-sm font-medium">{t('hottest.roads')}</p>
      <ul className="grid gap-1">
        {rankFreshRoads(roads, nowMs).map(({ road, reading }) => {
          const level = reading.status as LiveLevel;
          const [middleLongitude, middleLatitude] =
            road.coordinates[Math.floor(road.coordinates.length / 2)];
          return (
            <li key={roadKey(road)}>
              <button
                className={ITEM_CLASS}
                onClick={() =>
                  onFocus({
                    key: roadKey(road),
                    latitude: middleLatitude,
                    longitude: middleLongitude,
                  })
                }
                type="button"
              >
                <Swatch
                  className="inline-block h-2 w-5 shrink-0 rounded-full"
                  color={colors[level]}
                />
                {t('hottest.roadLabel', {
                  level: t(`legend.levels.${level}`),
                  percent: Math.round((reading.ratio ?? 0) * 100),
                })}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The two short rankings; each item pans the map to its place and opens its tooltip. */
function Hottest({
  data,
  nowMs,
  dark,
  onFocus,
}: PanelRankingProps & { data: LiveData; nowMs: number }) {
  const { t } = useTranslation(LIVE_NS);
  const delays = rankHottestDelays(data.delays);
  const hasRoads = rankFreshRoads(data.roads, nowMs).length > 0;
  if (delays.length === 0 && !hasRoads) {
    return <Paragraph tone="muted">{t('hottest.empty')}</Paragraph>;
  }
  return (
    <div className="grid gap-3">
      <Heading level={3} size={5}>
        {t('hottest.title')}
      </Heading>
      {delays.length > 0 ? <DelayRanking delays={delays} dark={dark} onFocus={onFocus} /> : null}
      {hasRoads ? (
        <RoadRanking dark={dark} nowMs={nowMs} onFocus={onFocus} roads={data.roads} />
      ) : null}
    </div>
  );
}

export interface LivePanelProps extends PanelRankingProps {
  data: LiveData | undefined;
  nowMs: number;
  updated: string | null;
  failed: boolean;
  refreshFailed: boolean;
  refetch: () => void;
  showRoads: boolean;
  showDelays: boolean;
  onShowRoads: (checked: boolean) => void;
  onShowDelays: (checked: boolean) => void;
}

/** The side panel (desktop column and phone sheet body): status, layer toggles, legend, note and rankings. */
export function LivePanel({
  data,
  nowMs,
  dark,
  onFocus,
  updated,
  failed,
  refreshFailed,
  refetch,
  showRoads,
  showDelays,
  onShowRoads,
  onShowDelays,
}: LivePanelProps) {
  const { t } = useTranslation(LIVE_NS);
  const empty =
    data !== undefined &&
    data.roads.length === 0 &&
    data.roadSpeeds.length === 0 &&
    data.delays.length === 0;
  return (
    <Card size="sm">
      <div className="grid gap-4">
        <div className="grid gap-1">
          <Heading level={2} size={4}>
            {t('page.title')}
          </Heading>
          {updated ? (
            <Paragraph tone="muted">{t('page.updated', { time: updated })}</Paragraph>
          ) : null}
        </div>
        {refreshFailed ? <Alert purpose="warning">{t('page.refreshFailed')}</Alert> : null}
        {failed ? (
          <div className="grid gap-2">
            <p className="text-sm text-error" role="alert">
              {t('page.loadFailed')}
            </p>
            <Button onClick={refetch} purpose="retry" size="sm">
              {t('page.retry')}
            </Button>
          </div>
        ) : null}
        {data ? (
          <>
            {empty ? (
              <Paragraph>{t('page.empty')}</Paragraph>
            ) : (
              <Hottest data={data} dark={dark} nowMs={nowMs} onFocus={onFocus} />
            )}
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium">{t('layers.title')}</legend>
              <Checkbox
                checked={showRoads}
                controlSize="sm"
                label={t('layers.roads')}
                onChange={(event) => onShowRoads(event.target.checked)}
              />
              <Checkbox
                checked={showDelays}
                controlSize="sm"
                label={t('layers.delays')}
                onChange={(event) => onShowDelays(event.target.checked)}
              />
            </fieldset>
            <Legend dark={dark} />
            <Paragraph tone="muted">{t('note')}</Paragraph>
          </>
        ) : null}
      </div>
    </Card>
  );
}
