import { useTranslation } from 'react-i18next';
import { useMatch } from 'react-router';
import { LanguageSwitcher, PublicLayout, ThemeOptions } from '@ksojecki/platform-web-platform';
import { NavMenuItem } from '@ksojecki/platform-ui/navigation';
import { projectConfig } from '../projectConfig';

export function AppLayout() {
  const { t } = useTranslation('layout');
  const onMap = useMatch(projectConfig.routes.map) !== null;
  const languageProps = {
    label: t('languageLabel'),
    storageKey: projectConfig.languageStorageKey,
  };

  return (
    <PublicLayout
      fullScreen={onMap}
      items={[
        { label: t('navMap'), to: projectConfig.routes.map },
        { label: t('navIdea'), to: projectConfig.routes.idea },
        { label: t('navSources'), to: projectConfig.routes.sources },
      ]}
      menuLabel={t('menuLabel')}
      brandLabel={t('appName')}
      brandTo={projectConfig.routes.home}
      footerText={t('footerText')}
      navbarWidth="full"
      width="wide"
    >
      <NavMenuItem label={t('navSettings')}>
        <LanguageSwitcher {...languageProps} variant="column" />
        <ThemeOptions palette="traffic" storageKey={projectConfig.themeStorageKey} />
      </NavMenuItem>
    </PublicLayout>
  );
}
