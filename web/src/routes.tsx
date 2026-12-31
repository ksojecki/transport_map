import { Navigate, Route, Routes } from 'react-router';
import { MapPage } from './map/MapPage';
import { AppLayout } from './layout/AppLayout';
import { ConsentGate } from './layout/ConsentGate';
import { NotFoundPage } from './layout/NotFoundPage';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { LivePage } from './live/LivePage';
import { isLiveTrafficEnabled } from './live/liveTrafficFlag';
import { DATA_STOP_ID, LandingPage } from './landing/LandingPage';
import { projectConfig } from './projectConfig';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route element={<LandingPage />} path={projectConfig.routes.home} />
        <Route
          element={
            <ConsentGate>
              <MapPage />
            </ConsentGate>
          }
          path={projectConfig.routes.map}
        />
        {isLiveTrafficEnabled() ? (
          <Route
            element={
              <ConsentGate>
                <LivePage />
              </ConsentGate>
            }
            path={projectConfig.routes.live}
          />
        ) : null}
        <Route element={<PrivacyPolicyPage />} path={projectConfig.routes.privacy} />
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
