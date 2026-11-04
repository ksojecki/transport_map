import { useTranslation } from 'react-i18next';
import { Card } from '@ksojecki/platform-ui/layout';
import { Link } from '@ksojecki/platform-ui/navigation';
import { Heading, Paragraph } from '@ksojecki/platform-ui/typography';
import { projectConfig } from '../../projectConfig';
import { MAP_NS } from '../i18n';

/** Introduction card shown over the map until an address is chosen. */
export function EmptyStateOverlay({ visible }: { visible: boolean }) {
  const { t } = useTranslation(MAP_NS);
  if (!visible) {
    return null;
  }
  return (
    <div className="pointer-events-none absolute inset-0 z-[1000] grid place-items-start justify-items-center p-4 lg:place-items-center">
      <Card className="pointer-events-auto w-full max-w-80" size="sm">
        <div className="grid gap-2">
          <Heading level={2} size={4}>
            {t('overlay.emptyTitle')}
          </Heading>
          <Paragraph tone="muted">{t('overlay.emptyText')}</Paragraph>
          <Link to={`${projectConfig.routes.home}#jak-czytac`}>{t('overlay.readingLink')}</Link>
        </div>
      </Card>
    </div>
  );
}
