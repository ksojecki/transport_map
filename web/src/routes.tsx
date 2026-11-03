import { Route, Routes } from 'react-router';
import { MapPage } from './map/MapPage';
import { AppLayout } from './layout/AppLayout';
import { NotFoundPage } from './layout/NotFoundPage';
import { LandingPage } from './landing/LandingPage';
import { IdeaPage } from './idea/IdeaPage';
import { SourcesPage } from './sources/SourcesPage';
import { projectConfig } from './projectConfig';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route element={<LandingPage />} path={projectConfig.routes.home} />
        <Route element={<MapPage />} path={projectConfig.routes.map} />
        <Route element={<IdeaPage />} path={projectConfig.routes.idea} />
        <Route element={<SourcesPage />} path={projectConfig.routes.sources} />
        <Route element={<NotFoundPage />} path="*" />
      </Route>
    </Routes>
  );
}
