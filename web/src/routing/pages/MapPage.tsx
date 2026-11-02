import { useTranslation } from 'react-i18next';
import { Spinner } from '@ksojecki/platform-ui/feedback';
import { Checkbox } from '@ksojecki/platform-ui/forms';
import { Card } from '@ksojecki/platform-ui/layout';
import { AddressPanel } from '../components/AddressPanel';
import { CoverageMap } from '../components/CoverageMap';
import { MapLegend } from '../components/MapLegend';
import { StatusToasts } from '../components/StatusToasts';
import { TravelOptionsPanel } from '../components/TravelOptionsPanel';
import { useAddressPicker } from '../hooks/useAddressPicker';
import { useCoverage } from '../hooks/useCoverage';
import { useTravelOptions } from '../hooks/useTravelOptions';
import { useTravelAvailability } from '../hooks/useTravelAvailability';
import type { TravelOptions } from '../hooks/useTravelOptions';
import type { TravelAvailability } from '../api';
import { ROUTING_NS } from '../i18n';

interface AvailabilityControlsProps {
  availability: TravelAvailability | null;
  failed: boolean;
  options: TravelOptions;
  onChange: <K extends keyof TravelOptions>(key: K, value: TravelOptions[K]) => void;
  disabled: boolean;
}

function AvailabilityControls({
  availability,
  failed,
  options,
  onChange,
  disabled,
}: AvailabilityControlsProps) {
  const { t } = useTranslation(ROUTING_NS);
  if (availability?.start && availability.end) {
    return (
      <TravelOptionsPanel
        availability={availability}
        disabled={disabled}
        onChange={onChange}
        options={options}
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

export function MapPage() {
  const { t } = useTranslation(ROUTING_NS);
  const picker = useAddressPicker();
  const { options, setOption } = useTravelOptions();
  const { availability, failed: availabilityFailed } = useTravelAvailability(options, setOption);
  const { state } = useCoverage(
    availability?.start && availability.end ? picker.point : null,
    options,
  );
  const searching = state.phase === 'loading';
  const ready = state.phase === 'ready' ? state : null;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto lg:grid lg:grid-cols-[18rem_minmax(0,1fr)] lg:overflow-hidden">
      <div className="flex flex-col gap-3 p-3 lg:overflow-y-auto">
        <StatusToasts addressStatus={picker.status} coverage={state} />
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
            />
          </div>
        </Card>
      </div>

      <div className="relative min-h-[24rem] flex-1 overflow-hidden p-3 lg:min-h-0 lg:pl-0">
        <CoverageMap
          coverage={ready ? { data: ready.data, origin: ready.origin } : null}
          point={picker.point}
        />
        <div className="absolute right-6 bottom-8 z-[1000] max-w-56 lg:right-3">
          <MapLegend includeRail={options.includeRail} />
        </div>
        {searching ? (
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
