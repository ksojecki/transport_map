import { useTranslation } from 'react-i18next';
import { Link } from '@ksojecki/platform-ui';
import { LanguageSwitcher, PublicLayout } from '@ksojecki/platform-web-platform';
import { projectConfig } from '../projectConfig';

export function AppLayout() {
  const { t } = useTranslation('layout');

  return (
    <PublicLayout
      actions={
        <>
          <Link asButton to={projectConfig.routes.map} tone="ghost">
            {t('navMap')}
          </Link>
          <Link asButton to={projectConfig.routes.sources} tone="ghost">
            {t('navSources')}
          </Link>
          <LanguageSwitcher
            className="select select-sm w-auto text-base-content"
            label={t('languageLabel')}
            storageKey={projectConfig.languageStorageKey}
          />
        </>
      }
      brandLabel={t('appName')}
      brandTo={projectConfig.routes.home}
      footerText={t('footerText')}
      width="wide"
    />
  );
}
