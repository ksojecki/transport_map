import { render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { PurposeUIProvider } from '@ksojecki/purpose-ui/provider';
import { reactRouter } from '@ksojecki/purpose-ui/react-router';
import { tablerIcons } from '@ksojecki/purpose-ui/tabler-icons';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../i18n/i18n';
import { storeConsent } from '../consent/consentPreference';
import { projectConfig } from '../projectConfig';
import { AppRoutes } from '../routes';

vi.mock('../map/MapPage', () => ({ MapPage: () => <div data-testid="map-page" /> }));
vi.mock('./LivePage', () => ({ LivePage: () => <div data-testid="live-page" /> }));

function setLiveMeta(content: string | null) {
  document.head.querySelector('meta[name="live-traffic"]')?.remove();
  if (content !== null) {
    const meta = document.createElement('meta');
    meta.name = 'live-traffic';
    meta.content = content;
    document.head.append(meta);
  }
}

function renderAt(path: string) {
  return render(
    <PurposeUIProvider
      colorScheme={{ palette: 'roadsign', storageKey: projectConfig.themeStorageKey }}
      icons={tablerIcons}
      router={reactRouter}
    >
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </I18nextProvider>
    </PurposeUIProvider>,
  );
}

describe('live traffic route and menu', () => {
  beforeEach(() => {
    localStorage.clear();
    storeConsent(projectConfig.consentStorageKey, false);
  });
  afterEach(() => {
    setLiveMeta(null);
    vi.restoreAllMocks();
  });

  it('serves no menu item and no route without the server flag', () => {
    setLiveMeta(null);
    const { container } = renderAt('/live');

    expect(screen.queryByTestId('live-page')).toBeNull();
    expect(screen.getByText('Page not found')).not.toBeNull();
    const megaMenu = container.querySelector('.megamenu') as HTMLElement;
    expect(megaMenu.querySelector('a[href="/live"]')).toBeNull();
  });

  it('adds the menu item and the route when the server sets the flag', () => {
    setLiveMeta('true');
    const { container } = renderAt('/live');

    expect(screen.getByTestId('live-page')).not.toBeNull();
    const megaMenu = container.querySelector('.megamenu') as HTMLElement;
    expect(megaMenu.querySelector('a[href="/live"]')?.textContent).toBe('Live traffic');
  });
});
