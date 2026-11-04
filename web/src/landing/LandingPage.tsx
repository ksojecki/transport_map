import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import {
  TbAlertTriangle,
  TbArrowDown,
  TbArrowRight,
  TbCheck,
  TbClock,
  TbDatabase,
  TbRuler,
  TbX,
} from '@ksojecki/platform-ui/icons';
import { Link } from '@ksojecki/platform-ui/navigation';
import { Heading, Paragraph } from '@ksojecki/platform-ui/typography';
import goodExampleMap from '../assets/landing-example-good.png';
import landingMap from '../assets/landing-map.png';
import weakExampleMap from '../assets/landing-example-weak.png';
import { dataSourceLinks, projectConfig } from '../projectConfig';

const EXAMPLE_TONES = {
  good: {
    badge: 'bg-success text-success-content',
    border: 'border-success',
    Icon: TbCheck,
  },
  weak: {
    badge: 'bg-error text-error-content',
    border: 'border-error',
    Icon: TbX,
  },
};

const LIMIT_ICONS = [TbRuler, TbDatabase, TbAlertTriangle];

function ExampleCard({ image, name }: { image: string; name: 'good' | 'weak' }) {
  const { t } = useTranslation('pages', { keyPrefix: 'landing' });
  const tone = EXAMPLE_TONES[name];

  return (
    <article className="flex flex-col overflow-hidden rounded-box border border-base-300 bg-base-100">
      <figure className="relative m-0">
        <img
          alt={t(`${name}Alt`)}
          className="block aspect-[1500/1068] w-full object-cover"
          src={image}
        />
        <span
          aria-hidden
          className={`absolute top-3 left-3 grid size-11 place-items-center rounded-full shadow-md ${tone.badge}`}
        >
          <tone.Icon aria-hidden className="size-6" />
        </span>
      </figure>
      <div className={`flex flex-col gap-2 border-t-4 p-5 ${tone.border}`}>
        <Heading className="text-xl font-extrabold" level={3}>
          {t(`${name}Title`)}
        </Heading>
        <Paragraph tone="muted">{t(`${name}Text`)}</Paragraph>
      </div>
    </article>
  );
}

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
    <section className="isolate grid items-center gap-10 rounded-box bg-base-200 p-6 lg:grid-cols-[5fr_7fr] lg:p-10">
      <div className="flex min-w-0 flex-col gap-7">
        <div className="relative inline-flex self-start rounded-box bg-accent px-6 py-5 text-accent-content shadow-lg">
          <Heading
            className="text-4xl leading-none font-black tracking-tight lg:text-5xl"
            level={1}
          >
            {t('title')}
          </Heading>
          <span
            aria-hidden
            className="absolute -bottom-16 left-10 -z-10 h-16 w-2.5 rounded-b bg-base-300"
          />
        </div>
        <p className="mt-12 max-w-[34ch] text-lg">{t('lead')}</p>
        <div>
          <Link asButton size="lg" to={projectConfig.routes.map} tone="primary">
            {t('cta')}
            <TbArrowRight aria-hidden />
          </Link>
        </div>
        <Link
          className="inline-flex items-center gap-1 self-start text-sm"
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
      <figure className="relative order-first m-0 overflow-hidden rounded-box border border-base-300 shadow-lg lg:order-none">
        <img alt={t('imageAlt')} className="block w-full" src={landingMap} />
        <span
          aria-hidden
          className="absolute top-[57%] left-[45%] size-24 -translate-1/2 animate-ping rounded-full border-4 border-success motion-reduce:hidden"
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
      <img
        alt=""
        aria-hidden
        className="absolute inset-0 -z-10 size-full object-cover opacity-25"
        src={landingMap}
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
          {why.map((paragraph, index) =>
            index === 0 ? (
              <Paragraph className="max-w-prose text-lg" key={paragraph}>
                {paragraph}
              </Paragraph>
            ) : (
              <Paragraph
                className="max-w-[32ch] border-l-4 border-accent pl-5 text-2xl leading-snug font-bold"
                key={paragraph}
              >
                {paragraph}
              </Paragraph>
            ),
          )}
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
          <p className="flex items-start gap-4 rounded-box border-2 border-dashed border-base-300 p-4 font-mono text-sm">
            <TbClock aria-hidden className="size-7 shrink-0" />
            {t('examplesText')}
          </p>
          <div className="grid gap-5 md:grid-cols-2">
            <ExampleCard image={goodExampleMap} name="good" />
            <ExampleCard image={weakExampleMap} name="weak" />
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
      </div>
      <ClosingBand />
    </div>
  );
}
