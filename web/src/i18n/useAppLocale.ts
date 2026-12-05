import { useTranslation } from 'react-i18next';
import { normalizeAppLocale, type AppLocale } from './locale';

/** Reads the active application locale from the i18next instance. */
export function useAppLocale(): AppLocale {
  const { i18n } = useTranslation();
  return normalizeAppLocale(i18n.resolvedLanguage ?? i18n.language);
}
