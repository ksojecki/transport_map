import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMatch } from 'react-router';
import { Button } from '@ksojecki/purpose-ui/actions';
import { LanguageSwitcher, NavMenuItem } from '@ksojecki/purpose-ui/navigation';
import { ColorSchemeOptions } from '@ksojecki/purpose-ui/theming';
import { storeLocale } from '../i18n/languagePreference';
import { normalizeAppLocale } from '../i18n/locale';
import { useAppLocale } from '../i18n/useAppLocale';
import { projectConfig } from '../projectConfig';
import { isLiveTrafficEnabled } from '../live/liveTrafficFlag';
import { ConsentControls } from './ConsentControls';
import { ConsentProvider } from './ConsentContext';
import { PublicLayout } from './PublicLayout';

const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'pl', name: 'Polski' },
];

export function AppLayout() {
  const { t, i18n } = useTranslation('layout');
  const locale = useAppLocale();
  const { t: tPrivacy } = useTranslation('privacy');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const onMap = useMatch(projectConfig.routes.map) !== null;
  const onLive = useMatch(projectConfig.routes.live) !== null;
  const liveEnabled = isLiveTrafficEnabled();

  function selectLanguage(code: string) {
    const next = normalizeAppLocale(code);
    storeLocale(projectConfig.languageStorageKey, next);
    void i18n.changeLanguage(next);
  }

  return (
    <ConsentProvider>
      <PublicLayout
        fullScreen={onMap || (liveEnabled && onLive)}
        footerActions={[
          { label: tPrivacy('footerSettings'), onClick: () => setSettingsOpen(true) },
        ]}
        footerLinks={[
          { label: 'Kamil Sojecki', to: 'https://sojecki.pl', external: true },
          { label: tPrivacy('policyLink'), to: projectConfig.routes.privacy },
        ]}
        items={[
          { label: t('navMap'), to: projectConfig.routes.map },
          ...(liveEnabled ? [{ label: t('navLive'), to: projectConfig.routes.live }] : []),
        ]}
        menuLabel={t('menuLabel')}
        brandLabel={t('appName')}
        brandTo={projectConfig.routes.home}
        navbarWidth="full"
        width="wide"
      >
        <NavMenuItem label={t('navSettings')}>
          <LanguageSwitcher
            label={t('languageLabel')}
            languages={LANGUAGES}
            onSelect={selectLanguage}
            value={locale}
            variant="column"
          />
          <ColorSchemeOptions
            labels={{ light: t('theme.light'), dark: t('theme.dark'), system: t('theme.system') }}
            palette="roadsign"
            storageKey={projectConfig.themeStorageKey}
            title={t('theme.title')}
          />
          <Button onClick={() => setSettingsOpen(true)} purpose="dismiss" size="sm">
            {tPrivacy('footerSettings')}
          </Button>
        </NavMenuItem>
      </PublicLayout>
      <ConsentControls onSettingsOpenChange={setSettingsOpen} settingsOpen={settingsOpen} />
    </ConsentProvider>
  );
}
