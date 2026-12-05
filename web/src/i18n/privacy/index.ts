import { en, type PrivacyResource } from './en';
import { pl } from './pl';

export const PRIVACY_NS = 'privacy';

/** Per-language resource bundles for the `privacy` namespace. */
export const privacyResources: Record<'en' | 'pl', { [PRIVACY_NS]: PrivacyResource }> = {
  en: { [PRIVACY_NS]: en },
  pl: { [PRIVACY_NS]: pl },
};
