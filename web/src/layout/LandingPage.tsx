import { useTranslation } from 'react-i18next';
import { Link } from '@ksojecki/platform-ui/navigation';
import { Heading, Paragraph } from '@ksojecki/platform-ui/typography';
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
          <Heading className="text-4xl font-bold" level={1}>
            {t('title')}
          </Heading>
          <p className="text-lg">{t('lead')}</p>
          <Paragraph tone="muted">{t('why')}</Paragraph>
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
