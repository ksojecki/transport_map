import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMatch } from 'react-router';
import { LanguageSwitcher, PublicLayout, ThemeOptions } from '@ksojecki/platform-web-platform';
import { Button } from '@ksojecki/platform-ui/actions';
import { NavMenuItem } from '@ksojecki/platform-ui/navigation';
import { projectConfig } from '../projectConfig';
import { ConsentControls } from './ConsentControls';
import { ConsentProvider } from './ConsentContext';

export function AppLayout() {
  const { t } = useTranslation('layout');
  const { t: tPrivacy } = useTranslation('privacy');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const onMap = useMatch(projectConfig.routes.map) !== null;
  const languageProps = {
    label: t('languageLabel'),
    storageKey: projectConfig.languageStorageKey,
  };

  return (
    <ConsentProvider>
      <PublicLayout
        fullScreen={onMap}
        footerActions={[
          { label: tPrivacy('footerSettings'), onClick: () => setSettingsOpen(true) },
        ]}
        footerLinks={[
          { label: 'Kamil Sojecki', to: 'https://sojecki.pl', external: true },
          { label: tPrivacy('policyLink'), to: projectConfig.routes.privacy },
        ]}
        items={[{ label: t('navMap'), to: projectConfig.routes.map }]}
        menuLabel={t('menuLabel')}
        brandLabel={t('appName')}
        brandTo={projectConfig.routes.home}
        navbarWidth="full"
        width="wide"
      >
        <NavMenuItem label={t('navSettings')}>
          <LanguageSwitcher {...languageProps} variant="column" />
          <ThemeOptions palette="roadsign" storageKey={projectConfig.themeStorageKey} />
          <Button onClick={() => setSettingsOpen(true)} size="sm" tone="ghost">
            {tPrivacy('footerSettings')}
          </Button>
        </NavMenuItem>
      </PublicLayout>
      <ConsentControls onSettingsOpenChange={setSettingsOpen} settingsOpen={settingsOpen} />
    </ConsentProvider>
  );
}
