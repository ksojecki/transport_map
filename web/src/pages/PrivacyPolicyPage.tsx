import { useTranslation } from 'react-i18next';
import { PageHeader, Section } from '@ksojecki/platform-ui/layout';
import { Paragraph } from '@ksojecki/platform-ui/typography';

export function PrivacyPolicyPage() {
  const { t } = useTranslation('privacy', { keyPrefix: 'policy' });
  const sections = t('sections', { returnObjects: true }) as {
    paragraphs: string[];
    title: string;
  }[];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('title')} />
      {sections.map((section) => (
        <Section key={section.title} title={section.title}>
          <div className="flex flex-col gap-3">
            {section.paragraphs.map((paragraph) => (
              <Paragraph key={paragraph}>{paragraph}</Paragraph>
            ))}
          </div>
        </Section>
      ))}
    </div>
  );
}
