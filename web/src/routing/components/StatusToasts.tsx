import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Toast, ToastRegion, type StatusPurpose } from '@ksojecki/platform-ui/feedback';
import { formatDate, useAppLocale, type AppLocale } from '@ksojecki/platform-web-platform';
import type { AddressStatus } from '../hooks/useAddressPicker';
import type { CoverageState } from '../hooks/useCoverage';
import { ROUTING_NS } from '../i18n';
import { describeError } from '../utils/errors';

const TOAST_VISIBLE_MS = 8000;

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
      if (state.data.status !== 'ok') {
        return [{ id: 'coverage', text: t(`results.status.${state.data.status}`), tone: 'error' }];
      }
      return state.data.coverage.providers
        .filter((item) => item.status === 'outside_coverage')
        .map((item) => ({
          id: `provider-${item.provider}`,
          text:
            item.start && item.end
              ? t('results.providerOutside', {
                  provider: item.provider,
                  start: formatDate(item.start, locale),
                  end: formatDate(item.end, locale),
                })
              : t('results.providerOutsideUnknown', { provider: item.provider }),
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

function ExpiringToast({ message }: { message: ToastMessage }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), TOAST_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, []);

  return visible ? <Toast purpose={message.tone}>{message.text}</Toast> : null;
}

export function StatusToasts({ addressStatus, coverage }: StatusToastsProps) {
  const { t } = useTranslation(ROUTING_NS);
  const locale = useAppLocale();
  const entries = [
    ...addressMessages(addressStatus, t).map((message) => ({ message, source: addressStatus })),
    ...coverageMessages(coverage, t, locale).map((message) => ({ message, source: coverage })),
  ];

  return (
    <ToastRegion className="z-[1100] max-w-sm" position="top-end">
      {entries.map(({ message, source }) => (
        <ExpiringToast key={`${message.id}-${sourceId(source)}`} message={message} />
      ))}
    </ToastRegion>
  );
}
