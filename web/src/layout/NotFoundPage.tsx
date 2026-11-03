import { useTranslation } from 'react-i18next';
import { PageHeader } from '@ksojecki/platform-ui/layout';
import { Link } from '@ksojecki/platform-ui/navigation';
import { projectConfig } from '../projectConfig';

export function NotFoundPage() {
  const { t } = useTranslation('layout');

  return (
    <PageHeader
      actions={
        <Link asButton to={projectConfig.routes.map}>
          {t('notFoundBack')}
        </Link>
      }
      title={t('notFoundTitle')}
    />
  );
}
