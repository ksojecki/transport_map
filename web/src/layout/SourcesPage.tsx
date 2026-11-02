import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from '@ksojecki/platform-ui/navigation';
import { Heading, Paragraph } from '@ksojecki/platform-ui/typography';
import { dataSourceLinks } from '../projectConfig';

const POLREGIO_URL = 'https://polregio.pl/pl/bip/rozklad-jazdy/';
const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

const gtfsLabels = ['ZTM Gdańsk', 'ZKM Gdynia', 'SKM', 'POLREGIO'];
const geocodingLabels = ['Photon', 'Nominatim'];
const tilesLabels = ['Protomaps'];

function SourceGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <Heading className="font-semibold" level={2}>
        {title}
      </Heading>
      {children}
    </div>
  );
}

function LinkList({ labels }: { labels: string[] }) {
  return (
    <div className="flex flex-row gap-2">
      {dataSourceLinks
        .filter((link) => labels.includes(link.label))
        .map((link) => (
          <Link key={link.to} rel="noreferrer" target="_blank" to={link.to}>
            {link.label}
          </Link>
        ))}
    </div>
  );
}

export function SourcesPage() {
  const { t } = useTranslation('pages', { keyPrefix: 'sources' });
  const methodology = t('methodology', { returnObjects: true }) as string[];

  return (
    <div className="flex flex-col gap-4">
      <Heading className="font-semibold" level={1}>
        {t('title')}
      </Heading>
      <Paragraph>{t('description')}</Paragraph>
      <SourceGroup title={t('gtfsTitle')}>
        <Paragraph>{t('gtfsText')}</Paragraph>
        <LinkList labels={gtfsLabels} />
      </SourceGroup>
      <SourceGroup title={t('geocodingTitle')}>
        <Paragraph>{t('geocodingText')}</Paragraph>
        <LinkList labels={geocodingLabels} />
        <Paragraph>
          {t('geocodingAttributionBefore')}
          <Link rel="noreferrer" target="_blank" to={OSM_COPYRIGHT_URL}>
            {t('geocodingAttributionLink')}
          </Link>
          {t('geocodingAttributionAfter')}
        </Paragraph>
      </SourceGroup>
      <SourceGroup title={t('tilesTitle')}>
        <Paragraph>{t('tilesText')}</Paragraph>
        <LinkList labels={tilesLabels} />
        <Paragraph>
          <Link rel="noreferrer" target="_blank" to={OSM_COPYRIGHT_URL}>
            {t('tilesAttribution')}
          </Link>
        </Paragraph>
      </SourceGroup>
      <SourceGroup title={t('methodologyTitle')}>
        <ul className="list-disc pl-6">
          {methodology.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
        <Paragraph>
          {t('polregioBefore')}
          <Link rel="noreferrer" target="_blank" to={POLREGIO_URL}>
            {t('polregioLink')}
          </Link>
          {t('polregioAfter')}
        </Paragraph>
      </SourceGroup>
    </div>
  );
}
