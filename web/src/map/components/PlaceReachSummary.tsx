import { useTranslation } from 'react-i18next';
import { DescriptionList } from '@ksojecki/purpose-ui/data';
import { Skeleton } from '@ksojecki/purpose-ui/feedback';
import { Paragraph } from '@ksojecki/purpose-ui/typography';
import type { PlaceReach } from '@ksojecki/transport-heat-map-shared/places';
import { useAppLocale } from '../../i18n/useAppLocale';
import type { PlaceAccess } from '../hooks/useResultSummary';
import { MAP_NS } from '../i18n';
import { formatCount } from '../journey';

const ONE_DECIMAL: Intl.NumberFormatOptions = { maximumFractionDigits: 1 };
const WHOLE_PERCENT: Intl.NumberFormatOptions = { style: 'percent', maximumFractionDigits: 0 };

/** Formatted name, area and share of one place. */
function usePlaceTexts() {
  const { t } = useTranslation(MAP_NS);
  const locale = useAppLocale();

  return function placeTexts({ name, kind, areaKm2, share }: PlaceReach) {
    // A share that would round to 0% still means something is reachable.
    const percent =
      share > 0 && share < 0.005
        ? `<${formatCount(0.01, locale, WHOLE_PERCENT)}`
        : formatCount(share, locale, WHOLE_PERCENT);

    return {
      name: kind === 'gmina' ? t('places.gmina', { name }) : name,
      area: t('overlay.areaValue', { value: formatCount(areaKm2, locale, ONE_DECIMAL) }),
      share: t(kind === 'gmina' ? 'places.shareOfGmina' : 'places.shareOfTown', { share: percent }),
    };
  };
}

function OwnPlace({ place }: { place: PlaceReach }) {
  const texts = usePlaceTexts()(place);

  return (
    <>
      <span className="flex justify-between gap-2 text-sm font-semibold">
        <span className="truncate">{texts.name}</span>
        <span className="whitespace-nowrap">{texts.area}</span>
      </span>
      <Paragraph className="text-xs" tone="muted">
        {texts.share}
      </Paragraph>
    </>
  );
}

/** Collapsed: the own place and how many other towns are reached. */
export function CompactPlaces({ places }: { places: PlaceAccess | null | undefined }) {
  const { t } = useTranslation(MAP_NS);
  let content;

  if (places === undefined) {
    content = (
      <>
        <Skeleton className="h-12 w-full" />
        <span className="sr-only">{t('places.loading')}</span>
      </>
    );
  } else if (places === null) {
    content = (
      <Paragraph className="text-xs" tone="muted">
        {t('places.failed')}
      </Paragraph>
    );
  } else {
    const { own, towns } = places;
    content = (
      <>
        {own ? <OwnPlace place={own} /> : null}
        {towns.length > 0 || !own ? (
          <Paragraph className="text-xs" tone="muted">
            {t(own ? 'places.otherTowns' : 'places.towns', { count: towns.length })}
          </Paragraph>
        ) : null}
      </>
    );
  }

  // The fixed minimum height keeps the card still while the boundaries load.
  return <div className="grid min-h-13 min-w-0 content-center">{content}</div>;
}

/** Expanded: every row, the own place first and then the towns in the order given. */
export function PlaceList({ places }: { places: PlaceAccess }) {
  const placeTexts = usePlaceTexts();
  const rows = places.own ? [places.own, ...places.towns] : places.towns;

  if (rows.length === 0) {
    return <CompactPlaces places={places} />;
  }

  return (
    <DescriptionList
      items={rows.map((place) => {
        const texts = placeTexts(place);

        return {
          key: `${place.kind}:${place.name}`,
          term: texts.name,
          description: `${texts.area} · ${texts.share}`,
        };
      })}
      className="text-sm"
      layout="stacked"
    />
  );
}
