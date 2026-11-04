import { useTranslation } from 'react-i18next';
import { Heading, Paragraph, Prose } from '@ksojecki/platform-ui/typography';

export function PrivacyPolicyPage() {
  const { t } = useTranslation('privacy', { keyPrefix: 'policy' });
  const sections = t('sections', { returnObjects: true }) as {
    closing?: string;
    items?: string[];
    paragraphs: string[];
    title: string;
  }[];

  return (
    <Prose>
      <Heading level={1}>{t('title')}</Heading>
      {sections.map((section) => (
        <section className="flex flex-col gap-4" key={section.title}>
          <Heading level={2}>{section.title}</Heading>
          {section.paragraphs.map((paragraph) => (
            <Paragraph key={paragraph}>{paragraph}</Paragraph>
          ))}
          {section.items && (
            <ul>
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
          {section.closing && <Paragraph>{section.closing}</Paragraph>}
        </section>
      ))}
    </Prose>
  );
}
