import { useTranslation } from 'react-i18next';
import { Card } from '@ksojecki/platform-ui';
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
        <label className="flex items-center gap-2 text-sm">
          <input
            checked={options.includeRail}
            className="checkbox checkbox-primary checkbox-sm"
            disabled={disabled}
            onChange={(event) => onChange('includeRail', event.target.checked)}
            type="checkbox"
          />
          {t('map.includeRail')}
        </label>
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
    <div className="flex flex-col gap-3">
      <StatusToasts addressStatus={picker.status} coverage={state} />
      <div className="grid gap-3 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
        <div className="flex flex-col gap-3">
          <Card className="card-sm">
            <div className="grid gap-4">
              <AddressPanel
                busy={picker.busy || searching}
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

        <div className="relative h-[70vh] min-h-[28rem] overflow-hidden rounded-box border border-base-300 lg:sticky lg:top-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-[calc(100vh-2rem)]">
          <CoverageMap
            coverage={ready ? { data: ready.data, origin: ready.origin } : null}
            point={picker.point}
          />
          {searching ? (
            <output
              aria-label={t('results.searching')}
              className="absolute inset-0 z-[1000] grid place-items-center bg-base-100/40"
            >
              <span className="loading loading-spinner loading-lg" />
            </output>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 lg:col-start-1 lg:row-start-2">
          <MapLegend includeRail={options.includeRail} />
        </div>
      </div>
    </div>
  );
}
