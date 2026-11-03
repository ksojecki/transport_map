import { useTranslation } from 'react-i18next';
import { Link } from '@ksojecki/platform-ui/navigation';
import { Heading, Paragraph } from '@ksojecki/platform-ui/typography';
import { projectConfig } from '../projectConfig';

export function IdeaPage() {
  const { t } = useTranslation('pages', { keyPrefix: 'idea' });
  const limits = t('limits', { returnObjects: true }) as string[];

  return (
    <div className="flex flex-col gap-4">
      <Heading className="text-4xl font-bold" level={1}>
        {t('title')}
      </Heading>
      <Paragraph>{t('lead')}</Paragraph>
      <Heading className="font-semibold" level={2}>
        {t('whyTitle')}
      </Heading>
      <Paragraph>{t('whyText')}</Paragraph>
      <Heading className="font-semibold" level={2}>
        {t('readingTitle')}
      </Heading>
      <Paragraph>{t('readingText')}</Paragraph>
      <Heading className="font-semibold" level={2}>
        {t('limitsTitle')}
      </Heading>
      <ul className="list-disc pl-6">
        {limits.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
      <div>
        <Link asButton to={projectConfig.routes.map} tone="primary">
          {t('cta')}
        </Link>
      </div>
    </div>
  );
}
