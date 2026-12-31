import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Toast, ToastRegion, type StatusPurpose } from '@ksojecki/purpose-ui/feedback';
import { formatDate, type AppLocale } from '../../i18n/locale';
import { useAppLocale } from '../../i18n/useAppLocale';
import type { CoverageResponse } from '@ksojecki/transport-heat-map-shared';
import type { AddressPoint } from '../api';
import type { AddressStatus } from '../hooks/useAddressPicker';
import type { CoverageState } from '../hooks/useCoverage';
import { MAP_NS } from '../i18n';
import { dataSourceLinks } from '../../projectConfig';
import { describeError } from './describeError';

const TOAST_VISIBLE_MS = 8000;
/** A local source's missing-data warning matters only to starts near its town. */
const LOCAL_WARNING_RADIUS_METERS = 15_000;

interface ToastMessage {
  id: string;
  text: string;
  tone: StatusPurpose;
}

export interface StatusToastsProps {
  addressStatus: AddressStatus;
  coverage: CoverageState;
}

function addressMessages(status: AddressStatus, t: TFunction): ToastMessage[] {
  switch (status.type) {
    case 'notFound':
      return [{ id: 'address', text: t('address.notFound'), tone: 'error' }];
    case 'error':
      return [{ id: 'address', text: describeError(status.error, t), tone: 'error' }];
    default:
      return [];
  }
}

/** Display name of a timetable feed id, as in the source credits; the raw id for an unknown feed. */
function providerName(provider: string): string {
  return dataSourceLinks.find((link) => link.id === provider)?.label ?? provider;
}

/** Equirectangular distance; accurate far beyond the 15 km it is compared with. */
function distanceMeters(from: AddressPoint, to: { latitude: number; longitude: number }): number {
  const north = (to.latitude - from.latitude) * 110540;
  const east = (to.longitude - from.longitude) * 111320 * Math.cos((from.latitude * Math.PI) / 180);
  return Math.hypot(north, east);
}

/** Local sources (with a `center`) warn only near their town; all others always warn. */
function isWarningRelevant(provider: string, origin: AddressPoint): boolean {
  const center = dataSourceLinks.find((link) => link.id === provider)?.center;
  return !center || distanceMeters(origin, center) <= LOCAL_WARNING_RADIUS_METERS;
}

type ProviderCoverage = CoverageResponse['coverage']['providers'][number];

/**
 * The import drops an optional local feed that failed, so it has no provider entry; list each such
 * local source as outside coverage, so its missing-data warning can show.
 */
function withDroppedLocalSources(providers: ProviderCoverage[]): ProviderCoverage[] {
  const missing = dataSourceLinks.filter(
    (link) => link.id && link.center && !providers.some((item) => item.provider === link.id),
  );
  return [
    ...providers,
    ...missing.map((link) => ({
      provider: link.id!,
      status: 'outside_coverage' as const,
      start: null,
      end: null,
    })),
  ];
}

function coverageMessages(state: CoverageState, t: TFunction, locale: AppLocale): ToastMessage[] {
  switch (state.phase) {
    case 'needAddress':
      return [{ id: 'coverage', text: t('results.needAddress'), tone: 'error' }];
    case 'invalid':
      return [{ id: 'coverage', text: t('results.invalidInput'), tone: 'error' }];
    case 'error':
      return [
        {
          id: 'coverage',
          text: t('results.failed', { message: describeError(state.error, t) }),
          tone: 'error',
        },
      ];
    case 'ready': {
      // Other non-ok statuses are valid results, shown inline by ResultNotice.
      if (state.data.status !== 'ok' && state.data.status !== 'no_origin_stops') {
        return [];
      }
      return withDroppedLocalSources(state.data.coverage.providers)
        .filter(
          (item) =>
            item.status === 'outside_coverage' && isWarningRelevant(item.provider, state.origin),
        )
        .map((item) => ({
          id: `provider-${item.provider}`,
          text:
            item.start && item.end
              ? t('results.providerOutside', {
                  provider: providerName(item.provider),
                  start: formatDate(item.start, locale),
                  end: formatDate(item.end, locale),
                })
              : t('results.providerOutsideUnknown', { provider: providerName(item.provider) }),
          tone: 'warning',
        }));
    }
    default:
      return [];
  }
}

const sourceIds = new WeakMap<object, number>();
let lastSourceId = 0;

/** Gives each state object a stable id, so a new result remounts its toast. */
function sourceId(source: object): number {
  if (!sourceIds.has(source)) {
    lastSourceId += 1;
    sourceIds.set(source, lastSourceId);
  }
  return sourceIds.get(source)!;
}

/** Warnings and errors stay until dismissed; routine messages expire on their own. */
function ExpiringToast({ dismissLabel, message }: { dismissLabel: string; message: ToastMessage }) {
  const [visible, setVisible] = useState(true);
  const persistent = message.tone === 'error' || message.tone === 'warning';

  useEffect(() => {
    if (persistent) {
      return;
    }
    const timer = setTimeout(() => setVisible(false), TOAST_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [persistent]);

  return visible ? (
    <Toast dismissLabel={dismissLabel} onDismiss={() => setVisible(false)} purpose={message.tone}>
      {message.text}
    </Toast>
  ) : null;
}

export function StatusToasts({ addressStatus, coverage }: StatusToastsProps) {
  const { t } = useTranslation(MAP_NS);
  const locale = useAppLocale();
  const entries = [
    ...addressMessages(addressStatus, t).map((message) => ({ message, source: addressStatus })),
    ...coverageMessages(coverage, t, locale).map((message) => ({ message, source: coverage })),
  ];

  return (
    <ToastRegion className="z-[1100] max-w-sm" position="top-end">
      {entries.map(({ message, source }) => (
        <ExpiringToast
          dismissLabel={t('toast.dismiss')}
          key={`${message.id}-${sourceId(source)}`}
          message={message}
        />
      ))}
    </ToastRegion>
  );
}
