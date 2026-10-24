import { useTranslation } from 'react-i18next';
import { Link } from '@ksojecki/platform-ui';
import landingMap from '../assets/landing-map.png';
import { projectConfig } from '../projectConfig';

export function LandingPage() {
  const { t } = useTranslation('pages', { keyPrefix: 'landing' });

  return (
    <div>
      <div className="hero-content flex-col gap-8 lg:flex-row-reverse">
        <img
          alt={t('imageAlt')}
          className="w-full max-w-xl rounded-box shadow-md"
          src={landingMap}
        />
        <div className="flex max-w-md flex-col gap-4">
          <h1 className="text-4xl font-bold">{t('title')}</h1>
          <p className="text-lg">{t('lead')}</p>
          <p className="text-base-content/70">{t('why')}</p>
          <div>
            <Link asButton to={projectConfig.routes.map} tone="primary">
              {t('cta')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
