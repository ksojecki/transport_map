import i18n from 'i18next';
import { initPlatformI18n, resolveInitialLocale } from '@ksojecki/platform-web-platform';
import { routingResources } from '../routing';
import { projectConfig } from '../projectConfig';
import { pagesResources } from './pages';

export const layoutResources = {
  en: {
    appName: 'Tricity Public Transport Coverage',
    languageLabel: 'Language',
    dataSources: 'Data sources',
    footerText: 'Timetable results are indicative and based on published GTFS feeds.',
    notFoundTitle: 'Page not found',
    notFoundBack: 'Back to the map',
    navMap: 'Map',
    navSources: 'Sources',
    menuLabel: 'Menu',
  },
  pl: {
    appName: 'Zakres transportu miejskiego w Trójmieście',
    languageLabel: 'Język',
    dataSources: 'Źródła danych',
    footerText: 'Wyniki są orientacyjne i opierają się na opublikowanych danych GTFS.',
    notFoundTitle: 'Nie znaleziono strony',
    notFoundBack: 'Wróć do mapy',
    navMap: 'Mapa',
    navSources: 'Źródła',
    menuLabel: 'Menu',
  },
};

initPlatformI18n(i18n, {
  resources: {
    en: { ...routingResources.en, layout: layoutResources.en, pages: pagesResources.en },
    pl: { ...routingResources.pl, layout: layoutResources.pl, pages: pagesResources.pl },
  },
  defaultNS: 'layout',
  lng: resolveInitialLocale(projectConfig.languageStorageKey),
});

export default i18n;
