import type { FooterLink } from '@ksojecki/purpose-ui/layout';

export const projectConfig = {
  title: 'Czy mam jakiś autobus?',
  languageStorageKey: 'transport-heat-map-language',
  themeStorageKey: 'transport-heat-map-theme',
  consentStorageKey: 'transport-heat-map-consent',
  routes: { home: '/', map: '/map', live: '/live', privacy: '/privacy' },
} as const;

/**
 * `id` is the timetable feed id; `unofficial` marks a feed that is not published by the operator or organiser.
 * `center` is set only for local sources: their missing-data warning is shown only near it.
 */
export const dataSourceLinks: (FooterLink & {
  id?: string;
  unofficial?: boolean;
  center?: { latitude: number; longitude: number };
})[] = [
  { external: true, id: 'gdansk', label: 'ZTM Gdańsk', to: 'https://www.ztm.gda.pl/' },
  { external: true, id: 'gdynia', label: 'ZKM Gdynia', to: 'https://www.zkmgdynia.pl/' },
  { external: true, id: 'skm', label: 'SKM', to: 'https://www.skm.pkp.pl/' },
  {
    external: true,
    id: 'wejherowo',
    label: 'MZK Wejherowo',
    to: 'https://mzkwejherowo.pl/',
    center: { latitude: 54.605, longitude: 18.235 },
  },
  {
    external: true,
    id: 'slupsk',
    label: 'ZIM Słupsk',
    to: 'https://zimslupsk.pl/',
    center: { latitude: 54.464, longitude: 17.029 },
  },
  {
    external: true,
    id: 'tczew',
    label: 'Komunikacja Miejska Tczew',
    to: 'https://komunikacja.tczew.pl/',
    center: { latitude: 54.092, longitude: 18.777 },
  },
  {
    external: true,
    id: 'bytow',
    label: 'Komunikacja Miejska Bytów',
    to: 'https://www.bytow.pl/',
    center: { latitude: 54.171, longitude: 17.492 },
    unofficial: true,
  },
  {
    external: true,
    id: 'polregio',
    label: 'POLREGIO',
    to: 'https://polregio.pl/pl/bip/rozklad-jazdy/',
  },
  { external: true, label: 'Protomaps', to: 'https://docs.protomaps.com/basemaps/downloads' },
  { external: true, label: 'OpenStreetMap', to: 'https://www.openstreetmap.org/copyright' },
];
