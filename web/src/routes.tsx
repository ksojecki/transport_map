import { Navigate, Route, Routes } from 'react-router';
import { MapPage } from './map/MapPage';
import { AppLayout } from './layout/AppLayout';
import { NotFoundPage } from './layout/NotFoundPage';
import { DATA_STOP_ID, LandingPage } from './landing/LandingPage';
import { projectConfig } from './projectConfig';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route element={<LandingPage />} path={projectConfig.routes.home} />
        <Route element={<MapPage />} path={projectConfig.routes.map} />
        <Route
          element={
            <Navigate replace to={{ pathname: projectConfig.routes.home, hash: DATA_STOP_ID }} />
          }
          path="/sources"
        />
        <Route element={<NotFoundPage />} path="*" />
      </Route>
    </Routes>
  );
}
