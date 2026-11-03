import { useTranslation } from 'react-i18next';
import { Alert } from '@ksojecki/platform-ui/feedback';
import type { CoverageState } from '../hooks/useCoverage';
import { MAP_NS } from '../i18n';

/** Explains a search that has no timetable data for the date or time; stop counts, including 0, live in the summary. */
export function ResultNotice({ coverage }: { coverage: CoverageState }) {
  const { t } = useTranslation(MAP_NS);

  if (coverage.phase !== 'ready') {
    return null;
  }
  const { status } = coverage.data;
  if (status === 'ok' || status === 'no_origin_stops') {
    return null;
  }

  return (
    <Alert purpose={status === 'outside_coverage' ? 'warning' : 'info'} variant="soft">
      {t(`results.status.${status}`)}
    </Alert>
  );
}
