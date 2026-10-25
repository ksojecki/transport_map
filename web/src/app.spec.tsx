import { fireEvent, render, screen } from '@testing-library/react';
import type * as RoutingUi from '@ksojecki/transport-heat-map-routing-ui';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveInitialLocale } from '@ksojecki/platform-web-platform';
import { projectConfig } from './projectConfig';

vi.mock('@ksojecki/transport-heat-map-routing-ui', async (importOriginal) => ({
  ...(await importOriginal<typeof RoutingUi>()),
  MapPage: () => <div data-testid="map-page" />,
}));

async function renderApp(languages: string[], path = '/map') {
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(languages);
  vi.resetModules();
  const { default: i18n } = await import('./i18n/i18n');
  // i18next is an external singleton, so re-resolve the startup language for each render.
  await i18n.changeLanguage(resolveInitialLocale(projectConfig.languageStorageKey));
  const { AppRoutes } = await import('./routes');
  const { I18nextProvider } = await import('react-i18next');

  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

describe('transport heat map app', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('detects Polish from the browser languages', async () => {
    await renderApp(['pl-PL', 'en']);

    expect(screen.getByTestId('map-page')).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Źródła' })).not.toBeNull();
    expect(document.documentElement.lang).toBe('pl');
  }, 10_000);

  it('falls back to English for other languages', async () => {
    await renderApp(['de-DE', 'fr']);

    expect(screen.getByRole('link', { name: 'Sources' })).not.toBeNull();
    expect(document.documentElement.lang).toBe('en');
  });

  it('persists an explicit language choice and prefers it over the browser language', async () => {
    const { unmount } = await renderApp(['pl-PL']);
    fireEvent.change(screen.getByLabelText('Język'), { target: { value: 'en' } });

    expect(screen.getByRole('link', { name: 'Sources' })).not.toBeNull();
    expect(localStorage.getItem(projectConfig.languageStorageKey)).toBe('en');
    unmount();

    await renderApp(['pl-PL']);
    expect(screen.getByRole('link', { name: 'Sources' })).not.toBeNull();
  });

  it('renders the landing page with a link to the map', async () => {
    await renderApp(['en'], '/');

    expect(screen.getByRole('img', { name: /heat map/i })).not.toBeNull();
    expect(screen.queryByTestId('map-page')).toBeNull();
    expect(screen.getByRole('link', { name: 'Open the map' }).getAttribute('href')).toBe('/map');
  });

  it('renders the sources page with methodology notes', async () => {
    await renderApp(['en'], '/sources');

    expect(screen.getByRole('heading', { name: 'Data and sources' })).not.toBeNull();
    expect(screen.getByText(/Walking is estimated in a straight line/)).not.toBeNull();
  });

  it('lists the data source credits on the sources page', async () => {
    await renderApp(['en'], '/sources');

    for (const name of ['ZTM Gdańsk', 'ZKM Gdynia', 'SKM', 'POLREGIO', 'Photon', 'Nominatim']) {
      expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    }
  });

  it('renders the not-found page for unknown routes', async () => {
    await renderApp(['en'], '/missing');

    expect(screen.getByText('Page not found')).not.toBeNull();
    expect(screen.queryByTestId('map-page')).toBeNull();
  });
});
