import { StrictMode, type ComponentType } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { PurposeUIProvider } from '@ksojecki/purpose-ui/provider';
import { reactRouter } from '@ksojecki/purpose-ui/react-router';
import { tablerIcons } from '@ksojecki/purpose-ui/tabler-icons';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { projectConfig } from '../projectConfig';

/** Mounts the routed application, hydrating when the root element already has markup. */
export function startClient(AppRoutes: ComponentType) {
  const rootElement = document.getElementById('root');

  if (rootElement === null) {
    throw new Error('Missing #root element for client startup.');
  }

  const app = (
    <StrictMode>
      <PurposeUIProvider
        colorScheme={{ palette: 'roadsign', storageKey: projectConfig.themeStorageKey }}
        icons={tablerIcons}
        router={reactRouter}
      >
        <QueryClientProvider client={new QueryClient()}>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </QueryClientProvider>
      </PurposeUIProvider>
    </StrictMode>
  );

  if (rootElement.hasChildNodes()) {
    hydrateRoot(rootElement, app);
    return;
  }

  createRoot(rootElement).render(app);
}
