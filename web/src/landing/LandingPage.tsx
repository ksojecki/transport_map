import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import {
  TbAlertTriangle,
  TbArrowDown,
  TbArrowRight,
  TbCheck,
  TbDatabase,
  TbRuler,
} from 'react-icons/tb';
import { Badge } from '@ksojecki/purpose-ui/feedback';
import { DescriptionList, Legend } from '@ksojecki/purpose-ui/data';
import { Hero } from '@ksojecki/purpose-ui/layout';
import { Link } from '@ksojecki/purpose-ui/navigation';
import { Heading, Paragraph } from '@ksojecki/purpose-ui/typography';
import landingMapDark from '../assets/landing-map-dark.webp';
import landingMap from '../assets/landing-map.webp';
import { dataSourceLinks, projectConfig } from '../projectConfig';
import { ExampleCard } from './ExampleCard';
import { ThemedImage } from './ThemedImage';

const LIMIT_ICONS = [TbRuler, TbDatabase, TbAlertTriangle];

// The stop marker is the one location signature: same size and colour wherever a place is marked.
function StopMarker({ className }: { className: string }) {
  return (
    <span
      aria-hidden
      className={`absolute size-6 rounded-full border-4 border-route-tram bg-base-100 ${className}`}
    />
  );
}

function Stop({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section
      className="relative grid scroll-mt-20 grid-cols-[minmax(0,1fr)] gap-5 pb-16 pl-12 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-10"
      id={id}
    >
      <StopMarker className="top-1 left-0.5" />
      <Heading className="self-start text-3xl font-medium" level={2}>
        {title}
      </Heading>
      <div className="flex min-w-0 flex-col gap-5">{children}</div>
    </section>
  );
}

const FIRST_STOP_ID = 'skad-ta-mapa';
export const DATA_STOP_ID = 'zrodla';
const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';
const AUTHOR_URL = 'https://sojecki.pl';
const SUPPI_URL = 'https://suppi.pl/kamils';
const POLREGIO_URL = 'https://polregio.pl/pl/bip/rozklad-jazdy/';
const GTFS_LABELS = [
  'ZTM Gdańsk',
  'ZKM Gdynia',
  'SKM',
  'MZK Wejherowo',
  'ZIM Słupsk',
  'Komunikacja Miejska Tczew',
  'Komunikacja Miejska Bytów',
  'POLREGIO',
];

function ExternalLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link rel="noreferrer" target="_blank" to={to}>
      {children}
    </Link>
  );
}

function DataCredits() {
  const { t } = useTranslation('pages', { keyPrefix: 'landing' });
  const gtfsLinks = dataSourceLinks.filter((link) => GTFS_LABELS.includes(link.label));
  const protomaps = dataSourceLinks.find((link) => link.label === 'Protomaps');

  const items = [
    {
      term: t('timetablesTitle'),
      description: (
        <span className="flex flex-col gap-1">
          <span className="flex flex-wrap gap-x-3">
            {gtfsLinks.map((link) => (
              <span key={link.to}>
                <ExternalLink to={link.to}>{link.label}</ExternalLink>
                {link.unofficial ? ` (${t('unofficial')})` : null}
              </span>
            ))}
          </span>
          <span>
            {t('polregioBefore')}
            <ExternalLink to={POLREGIO_URL}>{t('polregioLink')}</ExternalLink>
            {t('polregioAfter')}
          </span>
        </span>
      ),
    },
    {
      term: t('addressesTitle'),
      description: (
        <>
          {t('addressesBefore')}
          <ExternalLink to={OSM_COPYRIGHT_URL}>{t('osmContributors')}</ExternalLink>
          {t('odbl')}
        </>
      ),
    },
    {
      term: t('basemapTitle'),
      description: (
        <>
          {protomaps ? <ExternalLink to={protomaps.to}>{protomaps.label}</ExternalLink> : null}
          {t('basemapBefore')}
          <ExternalLink to={OSM_COPYRIGHT_URL}>{t('osmContributors')}</ExternalLink>
          {t('odbl')}
        </>
      ),
    },
  ];

  return <DescriptionList items={items} />;
}

function LandingHero() {
  const { t } = useTranslation('pages', { keyPrefix: 'landing' });

  return (
    <Hero
      className="items-stretch md:items-center"
      media={
        <figure className="relative m-0 overflow-hidden rounded-box border border-base-300">
          <ThemedImage
            alt={t('imageAlt')}
            className="block w-full max-lg:aspect-[4/3] max-lg:object-cover"
            dark={landingMapDark}
            light={landingMap}
          />
          <StopMarker className="top-3/5 left-3/5 -translate-1/2" />
        </figure>
      }
      title={t('title')}
    >
      <Badge data-region-badge purpose="error" size="lg" variant="solid">
        {t('region')}
      </Badge>
      <Paragraph className="max-w-[34ch] text-lg">{t('lead')}</Paragraph>
      <div>
        <Link asButton className="max-lg:w-full" size="lg" to={projectConfig.routes.map}>
          {t('cta')}
          <TbArrowRight aria-hidden />
        </Link>
      </div>
      <Link
        className="hidden items-center gap-1 self-start text-sm lg:inline-flex"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById(FIRST_STOP_ID)?.scrollIntoView();
        }}
        to={{ hash: FIRST_STOP_ID }}
      >
        {t('scrollCue')}
        <TbArrowDown aria-hidden />
      </Link>
    </Hero>
  );
}

function LimitsList({ limits }: { limits: string[] }) {
  return (
    <ul className="flex flex-col">
      {limits.map((item, index) => {
        const Icon = LIMIT_ICONS[index] ?? TbAlertTriangle;

        return (
          <li
            className="grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-4 border-base-300 py-4 not-last:border-b"
            key={item}
          >
            <Icon aria-hidden className="size-7 opacity-70" />
            <span>{item}</span>
          </li>
        );
      })}
    </ul>
  );
}

function ClosingBand() {
  const { t } = useTranslation('pages', { keyPrefix: 'landing' });

  return (
    <div className="relative isolate flex justify-center overflow-hidden rounded-box bg-base-200 py-16">
      <ThemedImage
        alt=""
        aria-hidden
        className="absolute inset-0 -z-10 size-full object-cover opacity-25"
        dark={landingMapDark}
        light={landingMap}
      />
      <Link asButton size="lg" to={projectConfig.routes.map}>
        {t('mapCta')}
        <TbArrowRight aria-hidden />
      </Link>
    </div>
  );
}

// Arriving via /#zrodla (map credits, old /sources links) must scroll to the section.
function useScrollToHash() {
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
    }
  }, [hash]);
}

export function LandingPage() {
  const { t } = useTranslation('pages', { keyPrefix: 'landing' });
  useScrollToHash();
  const why = t('why', { returnObjects: true }) as string[];
  const audience = t('audience', { returnObjects: true }) as string[];
  const limits = t('limits', { returnObjects: true }) as string[];

  return (
    <div className="flex flex-col gap-10">
      <LandingHero />
      <div className="relative mx-auto flex w-full max-w-6xl flex-col">
        <span aria-hidden className="absolute inset-y-0 left-3 w-1 rounded-full bg-route-tram" />
        <Stop id={FIRST_STOP_ID} title={t('whyTitle')}>
          {why.map((paragraph) => (
            <Paragraph className="max-w-prose text-lg" key={paragraph}>
              {paragraph}
            </Paragraph>
          ))}
        </Stop>
        <Stop title={t('audienceTitle')}>
          <ul className="flex flex-col divide-y divide-base-300">
            {audience.map((item) => (
              <li className="flex items-center gap-4 py-4 leading-snug" key={item}>
                <span
                  aria-hidden
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-accent-content"
                >
                  <TbCheck />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </Stop>
        <Stop title={t('examplesTitle')}>
          <div className="grid gap-5 md:grid-cols-2">
            <ExampleCard name="good" />
            <ExampleCard name="weak" />
          </div>
        </Stop>
        <Stop id="jak-czytac" title={t('readingTitle')}>
          <Legend
            items={[
              { color: 'var(--color-success)', label: t('legendShort') },
              { color: 'var(--color-accent)', label: t('legendMedium') },
              { color: 'var(--color-error)', label: t('legendLong') },
            ]}
            label={t('legendLabel')}
          />
          <Paragraph className="max-w-prose text-lg">{t('readingText')}</Paragraph>
          <Paragraph className="max-w-prose text-lg">{t('resultText')}</Paragraph>
        </Stop>
        <Stop title={t('limitsTitle')}>
          <LimitsList limits={limits} />
        </Stop>
        <Stop id={DATA_STOP_ID} title={t('dataTitle')}>
          <DataCredits />
        </Stop>
        <Stop id="autor" title={t('authorTitle')}>
          <Paragraph className="max-w-prose text-lg">
            {t('aboutBefore')}
            <ExternalLink to={AUTHOR_URL}>{t('aboutLink')}</ExternalLink>
            {t('aboutAfter')}
          </Paragraph>
          <Paragraph className="max-w-prose text-lg">{t('sponsorText')}</Paragraph>
          <div>
            <Link asButton rel="noreferrer" target="_blank" to={SUPPI_URL}>
              {t('sponsorCta')}
            </Link>
          </div>
        </Stop>
      </div>
      <ClosingBand />
    </div>
  );
}
