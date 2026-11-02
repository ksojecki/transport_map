import { useTranslation } from 'react-i18next';
import { Route, Routes } from 'react-router';
import { PageHeader } from '@ksojecki/platform-ui/layout';
import { Link } from '@ksojecki/platform-ui/navigation';
import { MapPage } from './routing';
import { AppLayout } from './layout/AppLayout';
import { LandingPage } from './layout/LandingPage';
import { SourcesPage } from './layout/SourcesPage';
import { projectConfig } from './projectConfig';

function NotFoundPage() {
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

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route element={<LandingPage />} path={projectConfig.routes.home} />
        <Route element={<MapPage />} path={projectConfig.routes.map} />
        <Route element={<SourcesPage />} path={projectConfig.routes.sources} />
        <Route element={<NotFoundPage />} path="*" />
      </Route>
    </Routes>
  );
}
