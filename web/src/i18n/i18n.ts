import i18n from 'i18next';
import { initI18n } from './initI18n';
import { resolveInitialLocale } from './languagePreference';
import { mapResources } from '../map/i18n';
import { projectConfig } from '../projectConfig';
import { pagesResources } from './pages';
import { privacyResources } from './privacy';

export const layoutResources = {
  en: {
    appName: 'Czy mam jakiś autobus?',
    languageLabel: 'Language',
    dataSources: 'Data sources',
    notFoundTitle: 'Page not found',
    notFoundBack: 'Back to the map',
    navMap: 'Map',
    menuLabel: 'Menu',
    navSettings: 'Settings',
    theme: { title: 'Theme', light: 'Light', dark: 'Dark', system: 'System' },
  },
  pl: {
    appName: 'Czy mam jakiś autobus?',
    languageLabel: 'Język',
    dataSources: 'Źródła danych',
    notFoundTitle: 'Nie znaleziono strony',
    notFoundBack: 'Wróć do mapy',
    navMap: 'Mapa',
    menuLabel: 'Menu',
    navSettings: 'Ustawienia',
    theme: { title: 'Motyw', light: 'Jasny', dark: 'Ciemny', system: 'Systemowy' },
  },
};

initI18n(i18n, {
  resources: {
    en: {
      ...mapResources.en,
      layout: layoutResources.en,
      pages: pagesResources.en,
      ...privacyResources.en,
    },
    pl: {
      ...mapResources.pl,
      layout: layoutResources.pl,
      pages: pagesResources.pl,
      ...privacyResources.pl,
    },
  },
  defaultNS: 'layout',
  lng: resolveInitialLocale(projectConfig.languageStorageKey),
});

export default i18n;
