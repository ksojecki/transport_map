import type { PlatformFooterLink } from '@ksojecki/platform-web-platform';

export const projectConfig = {
  title: 'Zakres transportu miejskiego w Trójmieście',
  languageStorageKey: 'transport-heat-map-language',
  routes: { home: '/', map: '/map', sources: '/sources' },
} as const;

export const dataSourceLinks: PlatformFooterLink[] = [
  { external: true, label: 'ZTM Gdańsk', to: 'https://www.ztm.gda.pl/' },
  { external: true, label: 'ZKM Gdynia', to: 'https://www.zkmgdynia.pl/' },
  { external: true, label: 'SKM', to: 'https://www.skm.pkp.pl/' },
  { external: true, label: 'POLREGIO', to: 'https://polregio.pl/pl/bip/rozklad-jazdy/' },
  { external: true, label: 'Photon', to: 'https://photon.komoot.io/' },
  { external: true, label: 'Nominatim', to: 'https://nominatim.org/' },
  { external: true, label: 'Protomaps', to: 'https://docs.protomaps.com/basemaps/downloads' },
  { external: true, label: 'OpenStreetMap', to: 'https://www.openstreetmap.org/copyright' },
];
