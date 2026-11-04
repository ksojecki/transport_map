import type { PlatformFooterLink } from '@ksojecki/platform-web-platform';

export const projectConfig = {
  title: 'Czy mam jakiś autobus?',
  languageStorageKey: 'transport-heat-map-language',
  themeStorageKey: 'transport-heat-map-theme',
  consentStorageKey: 'transport-heat-map-consent',
  routes: { home: '/', map: '/map', privacy: '/privacy' },
} as const;

export const dataSourceLinks: PlatformFooterLink[] = [
  { external: true, label: 'ZTM Gdańsk', to: 'https://www.ztm.gda.pl/' },
  { external: true, label: 'ZKM Gdynia', to: 'https://www.zkmgdynia.pl/' },
  { external: true, label: 'SKM', to: 'https://www.skm.pkp.pl/' },
  { external: true, label: 'POLREGIO', to: 'https://polregio.pl/pl/bip/rozklad-jazdy/' },
  { external: true, label: 'Protomaps', to: 'https://docs.protomaps.com/basemaps/downloads' },
  { external: true, label: 'OpenStreetMap', to: 'https://www.openstreetmap.org/copyright' },
];
