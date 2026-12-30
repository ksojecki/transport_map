import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, ExpandToggle } from '@ksojecki/purpose-ui/actions';
import { TbChevronDown } from 'react-icons/tb';
import { Card } from '@ksojecki/purpose-ui/layout';
import { Paragraph } from '@ksojecki/purpose-ui/typography';
import type { AccessBenchmarkResponse } from '@ksojecki/transport-heat-map-shared';
import { compareWithTricity } from '../accessSummary';
import { MAP_NS } from '../i18n';
import { useIsDesktop } from '../hooks/useIsDesktop';
import type { CoverageState } from '../hooks/useCoverage';
import type { PlaceAccess } from '../hooks/useResultSummary';
import type { TravelOptions } from '../hooks/useTravelOptions';
import { CompactPlaces, PlaceList } from './PlaceReachSummary';
import { TricityComparisonDetails } from './TricityComparison';

export type ReadyCoverage = Extract<CoverageState, { phase: 'ready' }>;

/** A search with no stops in range is a valid result and reads as 0, like any other count. */
export function hasStopCount(ready: ReadyCoverage | null): ready is ReadyCoverage {
  return ready?.data.status === 'ok' || ready?.data.status === 'no_origin_stops';
}

interface ResultSummaryProps {
  options: TravelOptions;
  ready: ReadyCoverage | null;
  /** `undefined` while the place boundaries load, `null` when they cannot be loaded. */
  places: PlaceAccess | null | undefined;
}

interface DetailedSummaryProps extends ResultSummaryProps {
  /** `undefined` while the benchmark is loading, `null` when none exists for these settings. */
  benchmark: AccessBenchmarkResponse | null | undefined;
}

/** Expanded body: every place, then the Tricity comparison for a start in the Tricity. */
function ResultDetails({
  options,
  ready,
  places,
  benchmark,
}: DetailedSummaryProps & { ready: ReadyCoverage; places: PlaceAccess }) {
  const comparison = compareWithTricity(ready, options, benchmark ?? null, places.own);

  return (
    <div className="grid gap-3">
      <PlaceList places={places} />
      {comparison ? <TricityComparisonDetails comparison={comparison} /> : null}
    </div>
  );
}

/** Desktop result card in the top right corner of the map; expands to show every place. */
export function ResultSummaryOverlay(props: DetailedSummaryProps) {
  const { ready, places } = props;
  const { t } = useTranslation(MAP_NS);
  const [expanded, setExpanded] = useState(false);
  const isDesktop = useIsDesktop();
  if (!isDesktop || !hasStopCount(ready)) {
    return null;
  }
  return (
    <div className="absolute top-6 right-6 z-[1000] w-96 max-w-[calc(100%-3rem)]">
      <Card size="sm">
        <div className={`flex gap-2 ${expanded ? 'items-start' : 'items-center'}`}>
          <div className="grid min-w-0 flex-1 gap-2">
            {ready.data.destinations.length === 0 ? (
              <Paragraph className="text-xs" tone="muted">
                {t('results.status.no_origin_stops')}
              </Paragraph>
            ) : null}
            {expanded && places ? (
              <section
                aria-label={t('places.listLabel')}
                className="max-h-[60dvh] overflow-y-auto"
                tabIndex={0}
              >
                <ResultDetails {...props} places={places} ready={ready} />
              </section>
            ) : (
              <CompactPlaces places={places} />
            )}
          </div>
          <Button
            aria-expanded={expanded}
            aria-label={t(expanded ? 'overlay.collapse' : 'overlay.expand')}
            disabled={!places}
            onClick={() => setExpanded((value) => !value)}
            size="sm"
            purpose="neutral"
            square
          >
            <TbChevronDown
              aria-hidden="true"
              className={`size-5 transition-transform ${expanded ? 'rotate-180' : ''}`}
            />
          </Button>
        </div>
      </Card>
    </div>
  );
}

/** The expandable list at the top of the phone sheet body; the sheet header cannot hold a button. */
export function SheetResultDetails(props: DetailedSummaryProps) {
  const { ready, places } = props;
  const { t } = useTranslation(MAP_NS);
  const [expanded, setExpanded] = useState(false);
  const id = useId();

  if (!hasStopCount(ready) || !places) {
    return null;
  }

  return (
    <div className="grid gap-2">
      <ExpandToggle
        controls={id}
        expanded={expanded}
        fullWidth
        label={t(expanded ? 'overlay.collapse' : 'overlay.expand')}
        onExpandedChange={setExpanded}
        purpose="neutral"
        showLabel
        size="sm"
      />
      <div hidden={!expanded} id={id}>
        {expanded ? <ResultDetails {...props} places={places} ready={ready} /> : null}
      </div>
    </div>
  );
}

/** The sheet header: the own place plus the journey limit, or null so the sheet renders no empty description. */
export function sheetSummary({ options, ready, places }: ResultSummaryProps) {
  if (!hasStopCount(ready)) {
    return null;
  }
  return (
    <span className="grid w-full gap-1 px-3 text-left text-sm font-normal">
      <CompactPlaces places={places} />
      <MinutesNote minutes={options.journeyLimit} />
    </span>
  );
}

function MinutesNote({ minutes }: { minutes: number }) {
  const { t } = useTranslation(MAP_NS);
  return (
    <Paragraph className="text-center text-xs" tone="muted">
      {t('map.contour', { minutes })}
    </Paragraph>
  );
}
