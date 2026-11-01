import { useTranslation } from 'react-i18next';
import { useMatch } from 'react-router';
import { Link } from '@ksojecki/platform-ui';
import { LanguageSwitcher, PublicLayout } from '@ksojecki/platform-web-platform';
import { projectConfig } from '../projectConfig';

export function AppLayout() {
  const { t } = useTranslation('layout');
  const onMap = useMatch(projectConfig.routes.map) !== null;
  const navLinks = (
    <>
      <Link asButton to={projectConfig.routes.map} tone="ghost">
        {t('navMap')}
      </Link>
      <Link asButton to={projectConfig.routes.sources} tone="ghost">
        {t('navSources')}
      </Link>
    </>
  );
  const languageProps = { label: t('languageLabel'), storageKey: projectConfig.languageStorageKey };

  return (
    <PublicLayout
      actions={
        <>
          {navLinks}
          <LanguageSwitcher {...languageProps} />
        </>
      }
      menuActions={
        <>
          {navLinks}
          <LanguageSwitcher {...languageProps} variant="list" />
        </>
      }
      menuLabel={t('menuLabel')}
      fullScreen={onMap}
      brandLabel={t('appName')}
      brandTo={projectConfig.routes.home}
      footerText={t('footerText')}
      width="wide"
    />
  );
}
