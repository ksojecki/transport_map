import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BottomSheet } from '@ksojecki/purpose-ui/layout';
import { Spinner } from '@ksojecki/purpose-ui/feedback';
import { useAppLocale } from '../i18n/useAppLocale';
import type { AppLocale } from '../i18n/locale';
import { MapCredits, MapCreditsBox } from '../map/components/MapLegend';
import { useDarkScheme } from '../map/hooks/useDarkScheme';
import { useIsDesktop } from '../map/hooks/useIsDesktop';
import { LiveMap, type LiveFocus } from './LiveMap';
import { LIVE_NS } from './i18n';
import { LiveCredits, LivePanel } from './LiveSidebar';
import { useLiveTraffic } from './useLiveTraffic';

const localeTag: Record<AppLocale, string> = { en: 'en-GB', pl: 'pl-PL' };

function clockTime(value: number, locale: AppLocale): string {
  return new Date(value).toLocaleTimeString(localeTag[locale], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function LivePage() {
  const { t } = useTranslation(LIVE_NS);
  const locale = useAppLocale();
  const live = useLiveTraffic();
  const dark = useDarkScheme();
  const isDesktop = useIsDesktop();
  const [showRoads, setShowRoads] = useState(true);
  const [showDelays, setShowDelays] = useState(true);
  const [focus, setFocus] = useState<LiveFocus | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const updated = live.updatedAt ? clockTime(live.updatedAt, locale) : null;

  const panel = (
    <LivePanel
      dark={dark}
      data={live.data}
      failed={live.failed}
      nowMs={live.nowMs}
      onFocus={setFocus}
      onShowDelays={setShowDelays}
      onShowRoads={setShowRoads}
      refetch={live.refetch}
      refreshFailed={live.refreshFailed}
      showDelays={showDelays}
      showRoads={showRoads}
      updated={updated}
    />
  );

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden lg:grid lg:grid-cols-[18rem_minmax(0,1fr)]">
      {isDesktop ? (
        <div className="relative min-h-0">
          <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 pb-28">{panel}</div>
          <footer className="absolute inset-x-0 bottom-0 grid gap-1 border-t border-base-300 bg-base-100/70 px-3 py-2 text-[11px] leading-tight backdrop-blur-md">
            <MapCredits />
            <LiveCredits />
          </footer>
        </div>
      ) : (
        <BottomSheet
          className="order-last max-h-[60dvh]"
          onOpenChange={setSheetOpen}
          open={sheetOpen}
          summary={updated ? t('page.updated', { time: updated }) : undefined}
          title={t('hottest.title')}
        >
          <div className="flex flex-col gap-3 p-3">{panel}</div>
        </BottomSheet>
      )}

      <div className="relative min-h-32 flex-1 overflow-hidden lg:min-h-0 lg:p-3 lg:pl-0">
        <LiveMap
          data={live.data}
          focus={focus}
          nowMs={live.nowMs}
          showDelays={showDelays}
          showRoads={showRoads}
        />
        <MapCreditsBox hidden={sheetOpen}>
          <MapCredits />
          <LiveCredits />
        </MapCreditsBox>
        {!live.data && !live.failed ? (
          <output
            aria-label={t('page.loading')}
            className="absolute inset-0 z-[1000] grid place-items-center bg-base-100/40"
          >
            <Spinner size="lg" />
          </output>
        ) : null}
      </div>
    </div>
  );
}
