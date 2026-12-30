import { render, screen } from '@testing-library/react';
import { createInstance } from 'i18next';
import { MemoryRouter } from 'react-router';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { MAP_NS, mapResources } from '../i18n';
import { MapCredits, MapLegend } from './MapLegend';

function renderLegend(language: 'en' | 'pl' = 'en', withCredits = true) {
  const i18n = createInstance();
  void i18n.use(initReactI18next).init({
    lng: language,
    resources: mapResources,
    defaultNS: MAP_NS,
    interpolation: { escapeValue: false },
  });

  return render(
    <MemoryRouter>
      <I18nextProvider i18n={i18n}>
        <MapLegend includeRail={false} />
        {withCredits ? <MapCredits /> : null}
      </I18nextProvider>
    </MemoryRouter>,
  );
}

describe('MapLegend', () => {
  it('links the OpenStreetMap copyright in a new tab', () => {
    renderLegend();

    const link = screen.getByRole('link', { name: '© OpenStreetMap contributors (ODbL)' });
    expect(link.getAttribute('href')).toBe('https://www.openstreetmap.org/copyright');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noreferrer');
  });

  it('links each timetable operator and disclaims POLREGIO S.A. liability', () => {
    renderLegend();

    const polregio = screen.getByRole('link', { name: 'POLREGIO S.A.' });
    expect(polregio.getAttribute('href')).toBe('https://polregio.pl/pl/bip/rozklad-jazdy/');
    expect(polregio.getAttribute('target')).toBe('_blank');
    expect(screen.getByRole('link', { name: 'ZTM Gdańsk' }).getAttribute('href')).toBe(
      'https://www.ztm.gda.pl/',
    );
    expect(screen.getByRole('link', { name: 'ZKM Gdynia' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'SKM' })).toBeTruthy();

    for (const [name, href] of [
      ['MZK Wejherowo', 'https://mzkwejherowo.pl/'],
      ['ZIM Słupsk', 'https://zimslupsk.pl/'],
      ['Komunikacja Miejska Tczew', 'https://komunikacja.tczew.pl/'],
      ['Komunikacja Miejska Bytów', 'https://www.bytow.pl/'],
    ]) {
      expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(href);
    }

    expect(screen.getAllByText(/\(unofficial\)/)).toHaveLength(1);
    expect(screen.getByText(/\(not liable for use of its data\)/)).toBeTruthy();
  });

  it('keeps the credits outside the collapsed legend', () => {
    const { container } = renderLegend();

    const details = container.querySelector('details');
    expect(details).not.toBeNull();
    expect(details?.hasAttribute('open')).toBe(false);
    const osmLink = screen.getByRole('link', { name: '© OpenStreetMap contributors (ODbL)' });
    expect(osmLink.closest('details')).toBeNull();
    expect(screen.getByRole('link', { name: 'Sources and licences' }).getAttribute('href')).toBe(
      '/#zrodla',
    );
  });

  it('keeps the credits out of the legend box', () => {
    renderLegend('en', false);

    expect(screen.queryByRole('link', { name: 'POLREGIO S.A.' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Leaflet' })).toBeNull();
  });

  it('labels the gradient ends with 0 and the journey maximum', () => {
    renderLegend();

    expect(screen.getByText('90 min')).not.toBeNull();
    expect(screen.getByText('Travel time')).not.toBeNull();
  });

  it('renders the credits in Polish', () => {
    renderLegend('pl');

    expect(screen.getByRole('link', { name: 'Źródła i licencje' })).not.toBeNull();
    expect(screen.getByText(/\(nie ponosi odpowiedzialności/)).not.toBeNull();
  });
});
