import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Spinner } from '@ksojecki/purpose-ui/feedback';
import { Checkbox } from '@ksojecki/purpose-ui/forms';
import { BottomSheet, Card } from '@ksojecki/purpose-ui/layout';
import { AddressPanel } from './components/AddressPanel';
import { CoverageMap } from './components/CoverageMap';
import { EmptyStateOverlay } from './components/MapOverlays';
import { MapCredits, MapCreditsBox, MapLegend } from './components/MapLegend';
import { ResultNotice } from './components/ResultNotice';
import {
  hasStopCount,
  ResultSummaryOverlay,
  SheetResultDetails,
  sheetSummary,
} from './components/ResultSummary';
import { StatusToasts } from './components/StatusToasts';
import { TravelOptionsPanel } from './components/TravelOptionsPanel';
import { useAddressPicker } from './hooks/useAddressPicker';
import { useCoverage, type CoverageState } from './hooks/useCoverage';
import { useIsDesktop } from './hooks/useIsDesktop';
import { useResultSummary } from './hooks/useResultSummary';
import { useRouteLines } from './hooks/useRouteLines';
import { useTravelOptions } from './hooks/useTravelOptions';
import { useTravelAvailability } from './hooks/useTravelAvailability';
import type { CoverageTiming } from '@ksojecki/transport-heat-map-shared';
import type { TravelOptions } from './hooks/useTravelOptions';
import type { TravelAvailability } from './api';
import type { RouteLinesControl } from './components/TravelOptionsPanel';
import { MAP_NS } from './i18n';

interface AvailabilityControlsProps {
  availability: TravelAvailability | null;
  failed: boolean;
  options: TravelOptions;
  onChange: <K extends keyof TravelOptions>(key: K, value: TravelOptions[K]) => void;
  disabled: boolean;
  routeLines: RouteLinesControl;
  timing?: CoverageTiming;
}

function AvailabilityControls({
  availability,
  failed,
  options,
  onChange,
  disabled,
  routeLines,
  timing,
}: AvailabilityControlsProps) {
  const { t } = useTranslation(MAP_NS);
  if (availability?.start && availability.end) {
    return (
      <TravelOptionsPanel
        availability={availability}
        disabled={disabled}
        onChange={onChange}
        options={options}
        routeLines={routeLines}
        timing={timing}
      />
    );
  }
  if (failed || availability?.start === null) {
    return (
      <div className="grid gap-2">
        <p className="text-sm text-error" role="alert">
          {t(failed ? 'results.availabilityFailed' : 'results.availabilityNone')}
        </p>
        <Checkbox
          checked={options.includeRail}
          controlSize="sm"
          disabled={disabled}
          label={t('map.includeRail')}
          onChange={(event) => onChange('includeRail', event.target.checked)}
        />
      </div>
    );
  }
  return null;
}

interface SearchPanelProps {
  availability: TravelAvailability | null;
  availabilityFailed: boolean;
  coverage: CoverageState;
  options: TravelOptions;
  picker: ReturnType<typeof useAddressPicker>;
  setOption: <K extends keyof TravelOptions>(key: K, value: TravelOptions[K]) => void;
  routeLines: RouteLinesControl;
}

/** The left column on desktop and the bottom sheet body on phones. Rendered once. */
function SearchPanel({
  availability,
  availabilityFailed,
  coverage,
  options,
  picker,
  setOption,
  routeLines,
}: SearchPanelProps) {
  const searching = coverage.phase === 'loading';
  return (
    <>
      <StatusToasts addressStatus={picker.status} coverage={coverage} />
      <Card size="sm">
        <div className="grid gap-4">
          <AddressPanel
            busy={picker.busy}
            disabled={searching}
            history={picker.history}
            input={picker.input}
            onInputChange={picker.changeInput}
            onSelectSaved={picker.selectSaved}
            onSelectSuggestion={picker.selectSuggestion}
            onSubmit={() => void picker.submit()}
            point={picker.point}
            suggestions={picker.suggestions}
          />
          <AvailabilityControls
            availability={availability}
            disabled={searching}
            failed={availabilityFailed}
            onChange={setOption}
            options={options}
            routeLines={routeLines}
            timing={coverage.phase === 'ready' ? coverage.data.timing : undefined}
          />
        </div>
      </Card>
      <ResultNotice coverage={coverage} />
    </>
  );
}

/** Opens the phone sheet on load and collapses it when a search becomes ready. */
function useSheetOpen(isReady: boolean) {
  const [open, setOpen] = useState(true);
  const [wasReady, setWasReady] = useState(false);
  if (isReady !== wasReady) {
    setWasReady(isReady);
    if (isReady) {
      setOpen(false);
    }
  }
  return [open, setOpen] as const;
}

export function MapPage() {
  const { t } = useTranslation(MAP_NS);
  const picker = useAddressPicker();
  const { options, setOption } = useTravelOptions();
  const routeLines = useRouteLines();
  const { availability, failed: availabilityFailed } = useTravelAvailability(options, setOption);
  const { state } = useCoverage(
    availability?.start && availability.end ? picker.point : null,
    options,
  );
  const summary = useResultSummary(state, options);
  const { ready } = summary;
  const isDesktop = useIsDesktop();
  const [sheetOpen, setSheetOpen] = useSheetOpen(hasStopCount(ready));
  const searchPanel = (
    <SearchPanel
      availability={availability}
      availabilityFailed={availabilityFailed}
      coverage={state}
      options={options}
      picker={picker}
      routeLines={routeLines}
      setOption={setOption}
    />
  );

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden lg:grid lg:grid-cols-[18rem_minmax(0,1fr)]">
      {isDesktop ? (
        <div className="relative min-h-0">
          <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 pb-28">{searchPanel}</div>
          {/* Frosted footer; the gradient lets scrolled content fade out beneath it. */}
          <footer className="absolute inset-x-0 bottom-0 border-t border-base-300 bg-base-100/70 px-3 py-2 text-[11px] leading-tight backdrop-blur-md">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 -top-6 h-6 bg-linear-to-t from-base-100/80 to-transparent"
            />
            <MapCredits />
          </footer>
        </div>
      ) : (
        <BottomSheet
          className="order-last max-h-[60dvh]"
          onOpenChange={setSheetOpen}
          open={sheetOpen}
          summary={sheetSummary(summary)}
          title={t('address.sheetTitle')}
        >
          <div className="flex flex-col gap-3 p-3">
            <SheetResultDetails {...summary} />
            {searchPanel}
          </div>
        </BottomSheet>
      )}

      <div className="relative min-h-32 flex-1 overflow-hidden lg:min-h-0 lg:p-3 lg:pl-0">
        <CoverageMap
          coverage={ready ? { data: ready.data, origin: ready.origin } : null}
          point={picker.point}
          routeLines={routeLines.mode}
        />
        <div className="absolute top-3 right-3 z-[1000] max-w-56 lg:top-auto lg:right-8 lg:bottom-8">
          <MapLegend includeRail={options.includeRail} />
        </div>
        <MapCreditsBox hidden={sheetOpen} />
        <ResultSummaryOverlay {...summary} />
        <EmptyStateOverlay visible={!picker.point && state.phase !== 'loading'} />
        {state.phase === 'loading' ? (
          <output
            aria-label={t('results.searching')}
            className="absolute inset-0 z-[1000] grid place-items-center bg-base-100/40"
          >
            <Spinner size="lg" />
          </output>
        ) : null}
      </div>
    </div>
  );
}
