import { useEffect } from 'react';
import {
  PublicLayout as UiPublicLayout,
  type PublicLayoutProps,
} from '@ksojecki/purpose-ui/layout';
import { useAppLocale } from '../i18n/useAppLocale';

/** The purpose-ui `PublicLayout` that also sets `<html lang>` to the app locale. */
export function PublicLayout(props: PublicLayoutProps) {
  const locale = useAppLocale();

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return <UiPublicLayout {...props} />;
}
