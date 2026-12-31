import { fireEvent, render, screen, within } from '@testing-library/react';
import type * as MapPageModule from './map/MapPage';
import { MemoryRouter } from 'react-router';
import { PurposeUIProvider } from '@ksojecki/purpose-ui/provider';
import { reactRouter } from '@ksojecki/purpose-ui/react-router';
import { tablerIcons } from '@ksojecki/purpose-ui/tabler-icons';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveInitialLocale } from './i18n/languagePreference';
import { storeConsent } from './consent/consentPreference';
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

describe('transport heat map app', () => {
  // A stored decision keeps the consent banner out of the way of the tests below.
  beforeEach(() => {
    localStorage.clear();
    storeConsent(projectConfig.consentStorageKey, false);
  });
  afterEach(() => vi.restoreAllMocks());

  it('detects Polish from the browser languages', async () => {
    await renderApp(['pl-PL', 'en']);

    expect(screen.getByTestId('map-page')).not.toBeNull();
    expect(screen.getAllByRole('link', { name: 'Mapa' })[0].getAttribute('aria-current')).toBe(
      'page',
    );
    expect(document.documentElement.lang).toBe('pl');
  }, 10_000);

  it('falls back to English for other languages', async () => {
    await renderApp(['de-DE', 'fr']);

    expect(screen.getAllByRole('link', { name: 'Map' }).length).toBeGreaterThan(0);
    expect(document.documentElement.lang).toBe('en');
  });

  it('persists an explicit language choice and prefers it over the browser language', async () => {
    const { unmount } = await renderApp(['pl-PL']);
    fireEvent.click(screen.getByRole('button', { name: 'Ustawienia' }));
    fireEvent.click(screen.getByRole('button', { hidden: true, name: 'English' }));

    expect(screen.getAllByRole('link', { name: 'Map' }).length).toBeGreaterThan(0);
    expect(localStorage.getItem(projectConfig.languageStorageKey)).toBe('en');
    unmount();

    await renderApp(['pl-PL']);
    expect(screen.getAllByRole('link', { name: 'Map' }).length).toBeGreaterThan(0);
  });

  it('offers the navigation and the language choice in the megamenu', async () => {
    const { container } = await renderApp(['en'], '/map');

    const megaMenu = within(container.querySelector('.megamenu') as HTMLElement);
    expect(megaMenu.getByRole('link', { hidden: true, name: 'Map' }).getAttribute('href')).toBe(
      '/map',
    );
    const navOrder = megaMenu
      .getAllByRole('link', { hidden: true })
      .map((link) => link.textContent)
      .filter((name) => ['Map', 'Sources'].includes(name ?? ''));
    expect(navOrder).toEqual(['Map']);
    expect(
      megaMenu.getByRole('link', { hidden: true, name: 'Map' }).getAttribute('aria-current'),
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
    expect(document.documentElement.getAttribute('data-theme')).toBe('roadsign-dark');
    document.documentElement.removeAttribute('data-theme');
  });

  it('renders the landing page with a link to the map', async () => {
    await renderApp(['en'], '/');

    expect(screen.getByRole('img', { name: /how far you can travel/i })).not.toBeNull();
    expect(screen.queryByTestId('map-page')).toBeNull();
    expect(screen.getByRole('link', { name: 'Open the map' }).getAttribute('href')).toBe('/map');
    expect(screen.getByRole('heading', { name: 'Where this map comes from' })).not.toBeNull();
    expect(
      screen.getByRole('link', { name: 'Where this map comes from' }).getAttribute('href'),
    ).toBe('/#skad-ta-mapa');
    expect(screen.getByRole('heading', { name: 'Not bad: Klonowa 4, Gdańsk' })).not.toBeNull();
    expect(
      screen.getByRole('heading', { name: 'Nothing runs here: Myśliborska 4C, Gdańsk' }),
    ).not.toBeNull();
  });

  it('states the voivodeship coverage and the missing buses on the landing page', async () => {
    await renderApp(['en'], '/');

    expect(screen.getByText(/It covers the Pomeranian Voivodeship only/)).not.toBeNull();
    expect(screen.getByText(/Most PKS and county \(powiat\) buses are missing/)).not.toBeNull();
  });

  it('lists the data source credits on the landing page', async () => {
    await renderApp(['en'], '/');

    for (const name of [
      'ZTM Gdańsk',
      'ZKM Gdynia',
      'SKM',
      'POLREGIO',
      'MZK Wejherowo',
      'ZIM Słupsk',
      'Komunikacja Miejska Tczew',
      'Komunikacja Miejska Bytów',
      'Protomaps',
    ]) {
      expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    }
  });

  it('redirects the old sources page to the landing data section', async () => {
    Element.prototype.scrollIntoView = vi.fn<() => void>();
    await renderApp(['en'], '/sources');

    expect(screen.getByRole('heading', { name: 'Data' })).not.toBeNull();
  });

  it('credits OpenStreetMap under the ODbL for the address data', async () => {
    await renderApp(['en'], '/');

    const credit = screen.getAllByRole('link', { name: 'OpenStreetMap contributors' })[0];
    expect(credit.getAttribute('href')).toBe('https://www.openstreetmap.org/copyright');
    expect(credit.parentElement?.textContent).toMatch(/address data ©.*\(ODbL\)/);
  });

  it('renders the privacy policy in English and Polish', async () => {
    const { unmount } = await renderApp(['en'], '/privacy');

    expect(screen.getByRole('heading', { name: 'Privacy policy' })).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Controller' })).not.toBeNull();
    expect(screen.getAllByText(/kamil@sojecki\.pl/).length).toBeGreaterThan(0);
    unmount();

    await renderApp(['pl-PL'], '/privacy');
    expect(screen.getByRole('heading', { name: 'Polityka prywatności' })).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Administrator' })).not.toBeNull();
  });

  it('links the privacy policy from the footer', async () => {
    await renderApp(['en'], '/');

    expect(screen.getByRole('link', { name: 'Privacy policy' }).getAttribute('href')).toBe(
      '/privacy',
    );
  });

  it('reopens the privacy settings from the footer after a decision', async () => {
    localStorage.removeItem(projectConfig.consentStorageKey);
    await renderApp(['en'], '/');

    fireEvent.click(screen.getByRole('button', { name: 'Accept all' }));
    expect(screen.queryByRole('region', { name: 'Your privacy' })).toBeNull();

    const buttons = screen.getAllByRole('button', { name: 'Privacy settings' });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[buttons.length - 1]);
    expect(screen.getByRole('dialog', { name: 'Privacy settings' })).not.toBeNull();
  });

  it('renders the not-found page for unknown routes', async () => {
    await renderApp(['en'], '/missing');

    expect(screen.getByText('Page not found')).not.toBeNull();
    expect(screen.queryByTestId('map-page')).toBeNull();
  });
});
