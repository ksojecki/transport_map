import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { TbAlertTriangle, TbArrowDown, TbArrowRight, TbCheck } from '@ksojecki/platform-ui/icons';
import { TbDatabase, TbRuler } from 'react-icons/tb';
import { Badge } from '@ksojecki/platform-ui/feedback';
import { Link } from '@ksojecki/platform-ui/navigation';
import { Heading, Paragraph } from '@ksojecki/platform-ui/typography';
import landingMapDark from '../assets/landing-map-dark.webp';
import landingMap from '../assets/landing-map.webp';
import { dataSourceLinks, projectConfig } from '../projectConfig';
import { ExampleCard } from './ExampleCard';
import { ThemedImage } from './ThemedImage';

const LIMIT_ICONS = [TbRuler, TbDatabase, TbAlertTriangle];

function Stop({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section
      className="relative grid scroll-mt-20 gap-5 pb-16 pl-12 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-10"
      id={id}
    >
      <span
        aria-hidden
        className="absolute top-1 left-0.5 size-6 rounded-full border-[6px] border-route-tram bg-base-100"
      />
      <Heading className="self-start text-3xl font-extrabold" level={2}>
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
const GTFS_LABELS = ['ZTM Gdańsk', 'ZKM Gdynia', 'SKM', 'POLREGIO'];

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

  return (
    <dl className="grid gap-x-6 gap-y-4 md:grid-cols-[10rem_minmax(0,1fr)]">
      <dt className="font-bold">{t('timetablesTitle')}</dt>
      <dd className="flex flex-col gap-1">
        <span className="flex flex-wrap gap-x-3">
          {gtfsLinks.map((link) => (
            <ExternalLink key={link.to} to={link.to}>
              {link.label}
            </ExternalLink>
          ))}
        </span>
        <span>
          {t('polregioBefore')}
          <ExternalLink to={POLREGIO_URL}>{t('polregioLink')}</ExternalLink>
          {t('polregioAfter')}
        </span>
      </dd>
      <dt className="font-bold">{t('addressesTitle')}</dt>
      <dd>
        {t('addressesBefore')}
        <ExternalLink to={OSM_COPYRIGHT_URL}>{t('osmContributors')}</ExternalLink>
        {t('odbl')}
      </dd>
      <dt className="font-bold">{t('basemapTitle')}</dt>
      <dd>
        {protomaps ? <ExternalLink to={protomaps.to}>{protomaps.label}</ExternalLink> : null}
        {t('basemapBefore')}
        <ExternalLink to={OSM_COPYRIGHT_URL}>{t('osmContributors')}</ExternalLink>
        {t('odbl')}
      </dd>
    </dl>
  );
}

function Hero() {
  const { t } = useTranslation('pages', { keyPrefix: 'landing' });

  return (
    <section className="isolate flex min-h-[calc(100dvh-9rem)] flex-col gap-5 rounded-box bg-base-200 p-4 lg:grid lg:min-h-0 lg:grid-cols-[5fr_7fr] lg:items-center lg:gap-10 lg:p-10">
      <div className="contents min-w-0 lg:flex lg:flex-col lg:gap-7">
        <div className="relative z-10 mb-3 inline-flex self-start rounded-box bg-accent px-4 py-3 pb-6 text-accent-content shadow-lg max-lg:order-2 max-lg:-mt-9 max-lg:mr-6 lg:px-6 lg:py-5 lg:pb-8">
          <Heading
            className="text-2xl leading-none font-black tracking-tight lg:text-5xl"
            level={1}
          >
            {t('title')}
          </Heading>
          <Badge
            className="absolute -bottom-3 left-3"
            data-region-badge
            purpose="error"
            size="lg"
            variant="solid"
          >
            {t('region')}
          </Badge>
          <span
            aria-hidden
            className="absolute -bottom-16 left-40 -z-10 hidden h-16 w-2.5 rounded-b bg-base-300 lg:block"
          />
        </div>
        <p className="max-w-[34ch] text-lg max-lg:order-4 max-lg:my-auto max-lg:text-base lg:mt-12">
          {t('lead')}
        </p>
        <div className="max-lg:order-5">
          <Link
            asButton
            className="max-lg:w-full"
            size="lg"
            to={projectConfig.routes.map}
            tone="primary"
          >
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
      </div>
      <figure className="relative m-0 overflow-hidden rounded-box border border-base-300 shadow-lg max-lg:order-1">
        <ThemedImage
          alt={t('imageAlt')}
          className="block w-full max-lg:aspect-[4/3] max-lg:object-cover"
          dark={landingMapDark}
          light={landingMap}
        />
        <span
          aria-hidden
          className="absolute top-[58%] left-[58.5%] size-24 -translate-1/2 animate-ping rounded-full border-4 border-success motion-reduce:hidden"
        />
      </figure>
    </section>
  );
}

function LimitsList({ limits }: { limits: string[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {limits.map((item, index) => {
        const Icon = LIMIT_ICONS[index] ?? TbAlertTriangle;

        return (
          <li
            className="grid grid-cols-[2rem_minmax(0,1fr)] items-start gap-4 rounded-r-box border-l-4 border-accent bg-base-200 p-4"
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
      <Link asButton size="lg" to={projectConfig.routes.map} tone="primary">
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
      <Hero />
      <div className="relative mx-auto flex w-full max-w-6xl flex-col">
        <span aria-hidden className="absolute inset-y-0 left-3 w-1.5 rounded-full bg-route-tram" />
        <Stop id={FIRST_STOP_ID} title={t('whyTitle')}>
          {why.map((paragraph) => (
            <Paragraph className="max-w-prose text-lg" key={paragraph}>
              {paragraph}
            </Paragraph>
          ))}
        </Stop>
        <Stop title={t('audienceTitle')}>
          <ul className="grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]">
            {audience.map((item) => (
              <li
                className="flex items-center gap-4 rounded-box border border-base-300 bg-base-200 p-5 leading-snug font-semibold md:flex-col md:items-start"
                key={item}
              >
                <span
                  aria-hidden
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-accent-content"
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
          <div
            aria-hidden
            className="flex flex-wrap items-center gap-6 rounded-box border border-base-300 bg-base-200 p-5"
          >
            <span className="h-4 min-w-40 flex-1 rounded-full bg-linear-to-r from-success via-accent to-error" />
            <span className="h-1.5 w-16 rounded-full bg-route-tram" />
            <span className="h-1.5 w-16 rounded-full bg-route-bus" />
          </div>
          <Paragraph className="max-w-prose text-lg">{t('readingText')}</Paragraph>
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
            <Link asButton rel="noreferrer" target="_blank" to={SUPPI_URL} tone="primary">
              {t('sponsorCta')}
            </Link>
          </div>
        </Stop>
      </div>
      <ClosingBand />
    </div>
  );
}
