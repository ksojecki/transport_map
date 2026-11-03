import { fireEvent, render, screen, within } from '@testing-library/react';
import type * as MapPageModule from './map/MapPage';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveInitialLocale } from '@ksojecki/platform-web-platform';
import { projectConfig } from './projectConfig';

vi.mock('./map/MapPage', async (importOriginal) => ({
  ...(await importOriginal<typeof MapPageModule>()),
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
    expect(screen.getAllByRole('link', { name: 'Idea' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Źródła' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Mapa' })[0].getAttribute('aria-current')).toBe(
      'page',
    );
    expect(document.documentElement.lang).toBe('pl');
  }, 10_000);

  it('falls back to English for other languages', async () => {
    await renderApp(['de-DE', 'fr']);

    expect(screen.getAllByRole('link', { name: 'Sources' }).length).toBeGreaterThan(0);
    expect(document.documentElement.lang).toBe('en');
  });

  it('persists an explicit language choice and prefers it over the browser language', async () => {
    const { unmount } = await renderApp(['pl-PL']);
    fireEvent.click(screen.getByRole('button', { name: 'Ustawienia' }));
    fireEvent.click(screen.getByRole('button', { hidden: true, name: 'English' }));

    expect(screen.getAllByRole('link', { name: 'Sources' }).length).toBeGreaterThan(0);
    expect(localStorage.getItem(projectConfig.languageStorageKey)).toBe('en');
    unmount();

    await renderApp(['pl-PL']);
    expect(screen.getAllByRole('link', { name: 'Sources' }).length).toBeGreaterThan(0);
  });

  it('offers the navigation and the language choice in the megamenu', async () => {
    const { container } = await renderApp(['en'], '/sources');

    const megaMenu = within(container.querySelector('.megamenu') as HTMLElement);
    expect(megaMenu.getByRole('link', { hidden: true, name: 'Map' }).getAttribute('href')).toBe(
      '/map',
    );
    expect(
      megaMenu.getByRole('link', { hidden: true, name: 'The idea' }).getAttribute('href'),
    ).toBe('/idea');
    const navOrder = megaMenu
      .getAllByRole('link', { hidden: true })
      .map((link) => link.textContent)
      .filter((name) => ['Map', 'The idea', 'Sources'].includes(name ?? ''));
    expect(navOrder).toEqual(['Map', 'The idea', 'Sources']);
    expect(
      megaMenu.getByRole('link', { hidden: true, name: 'Sources' }).getAttribute('aria-current'),
    ).toBe('page');
    expect(
      megaMenu.getByRole('button', { hidden: true, name: 'Polski' }).getAttribute('aria-pressed'),
    ).toBe('false');
    expect(
      megaMenu.getByRole('button', { hidden: true, name: 'English' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('groups language and theme under Settings and applies the dark theme', async () => {
    await renderApp(['en']);

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('button', { hidden: true, name: 'English' })).not.toBeNull();
    for (const name of ['Light', 'Dark', 'System']) {
      expect(screen.getByRole('button', { hidden: true, name })).not.toBeNull();
    }

    fireEvent.click(screen.getByRole('button', { hidden: true, name: 'Dark' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('traffic-dark');
    document.documentElement.removeAttribute('data-theme');
  });

  it('renders the landing page with a link to the map', async () => {
    await renderApp(['en'], '/');

    expect(screen.getByRole('img', { name: /how far you can travel/i })).not.toBeNull();
    expect(screen.queryByTestId('map-page')).toBeNull();
    expect(screen.getByRole('link', { name: 'Open the map' }).getAttribute('href')).toBe('/map');
    expect(screen.getByRole('link', { name: 'Read the idea' }).getAttribute('href')).toBe('/idea');
  });

  it('renders the idea page with a link to the map', async () => {
    await renderApp(['en'], '/idea');

    expect(screen.getByRole('heading', { level: 1, name: 'The 15-minute city' })).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Open the map' }).getAttribute('href')).toBe('/map');
    expect(screen.queryByTestId('map-page')).toBeNull();
  });

  it('renders the sources page with methodology notes', async () => {
    await renderApp(['en'], '/sources');

    expect(screen.getByRole('heading', { name: 'Data and sources' })).not.toBeNull();
    expect(screen.getByText(/Walking is estimated in a straight line/)).not.toBeNull();
  });

  it('lists the data source credits on the sources page', async () => {
    await renderApp(['en'], '/sources');

    for (const name of ['ZTM Gdańsk', 'ZKM Gdynia', 'SKM', 'POLREGIO']) {
      expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    }
  });

  it('credits OpenStreetMap under the ODbL for the address data', async () => {
    await renderApp(['en'], '/sources');

    const credit = screen.getByRole('link', { name: 'OpenStreetMap contributors' });
    expect(credit.getAttribute('href')).toBe('https://www.openstreetmap.org/copyright');
    expect(credit.parentElement?.textContent).toMatch(/Address data ©.*\(ODbL\)/);
  });

  it('renders the not-found page for unknown routes', async () => {
    await renderApp(['en'], '/missing');

    expect(screen.getByText('Page not found')).not.toBeNull();
    expect(screen.queryByTestId('map-page')).toBeNull();
  });
});
