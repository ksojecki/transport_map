import { useTranslation } from 'react-i18next';
import { PageHeader } from '@ksojecki/ui/layout';
import { Link } from '@ksojecki/ui/navigation';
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
