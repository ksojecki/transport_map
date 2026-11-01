import { useTranslation } from 'react-i18next';
import { useMatch } from 'react-router';
import { LanguageSwitcher, PublicLayout } from '@ksojecki/platform-web-platform';
import { projectConfig } from '../projectConfig';

export function AppLayout() {
  const { t } = useTranslation('layout');
  const onMap = useMatch(projectConfig.routes.map) !== null;
  const languageProps = { label: t('languageLabel'), storageKey: projectConfig.languageStorageKey };

  return (
    <PublicLayout
      end={<LanguageSwitcher {...languageProps} />}
      fullScreen={onMap}
      items={[
        { label: t('navMap'), to: projectConfig.routes.map },
        { label: t('navSources'), to: projectConfig.routes.sources },
      ]}
      menuEnd={<LanguageSwitcher {...languageProps} variant="list" />}
      menuLabel={t('menuLabel')}
      brandLabel={t('appName')}
      brandTo={projectConfig.routes.home}
      footerText={t('footerText')}
      width="wide"
    />
  );
}
