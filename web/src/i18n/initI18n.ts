import type { i18n as I18nInstance, Resource } from 'i18next';
import { initReactI18next } from 'react-i18next';

/** Initializes i18next once with the given resources; later calls return the instance unchanged. */
export function initI18n(
  i18nInstance: I18nInstance,
  { resources, defaultNS, lng = 'en' }: { resources: Resource; defaultNS?: string; lng?: string },
): I18nInstance {
  if (i18nInstance.isInitialized) {
    return i18nInstance;
  }

  void i18nInstance.use(initReactI18next).init({
    resources,
    lng,
    fallbackLng: 'en',
    defaultNS,
    interpolation: { escapeValue: false },
  });

  return i18nInstance;
}
