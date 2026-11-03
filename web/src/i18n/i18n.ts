import i18n from 'i18next';
import {
  initPlatformI18n,
  platformResources,
  resolveInitialLocale,
} from '@ksojecki/platform-web-platform';
import { mapResources } from '../map/i18n';
import { projectConfig } from '../projectConfig';
import { pagesResources } from './pages';

export const layoutResources = {
  en: {
    appName: 'Czy mam jakiś autobus?',
    languageLabel: 'Language',
    dataSources: 'Data sources',
    footerText: 'Timetable results are indicative and based on published GTFS feeds.',
    notFoundTitle: 'Page not found',
    notFoundBack: 'Back to the map',
    navMap: 'Map',
    navIdea: 'The idea',
    navSources: 'Sources',
    menuLabel: 'Menu',
    navSettings: 'Settings',
  },
  pl: {
    appName: 'Czy mam jakiś autobus?',
    languageLabel: 'Język',
    dataSources: 'Źródła danych',
    footerText: 'Wyniki są orientacyjne i opierają się na opublikowanych danych GTFS.',
    notFoundTitle: 'Nie znaleziono strony',
    notFoundBack: 'Wróć do mapy',
    navMap: 'Mapa',
    navIdea: 'Idea',
    navSources: 'Źródła',
    menuLabel: 'Menu',
    navSettings: 'Ustawienia',
  },
};

initPlatformI18n(i18n, {
  resources: {
    en: {
      ...mapResources.en,
      common: platformResources.en.common,
      layout: layoutResources.en,
      pages: pagesResources.en,
    },
    pl: {
      ...mapResources.pl,
      common: platformResources.pl.common,
      layout: layoutResources.pl,
      pages: pagesResources.pl,
    },
  },
  defaultNS: 'layout',
  lng: resolveInitialLocale(projectConfig.languageStorageKey),
});

export default i18n;
