import { useTranslation } from 'react-i18next';
import { Card } from '@ksojecki/purpose-ui/layout';
import { TbCheck, TbX } from '@ksojecki/purpose-ui/icons';
import { Heading, Paragraph } from '@ksojecki/purpose-ui/typography';
import goodExampleMapDark from '../assets/landing-example-good-dark.webp';
import goodExampleMap from '../assets/landing-example-good.webp';
import weakExampleMapDark from '../assets/landing-example-weak-dark.webp';
import weakExampleMap from '../assets/landing-example-weak.webp';
import { ThemedImage } from './ThemedImage';

const EXAMPLE_TONES = {
  good: {
    badge: 'bg-success text-success-content',
    Icon: TbCheck,
  },
  weak: {
    badge: 'bg-error text-error-content',
    Icon: TbX,
  },
};

const EXAMPLE_IMAGES = {
  good: { light: goodExampleMap, dark: goodExampleMapDark },
  weak: { light: weakExampleMap, dark: weakExampleMapDark },
};

export function ExampleCard({ name }: { name: 'good' | 'weak' }) {
  const { t } = useTranslation('pages', { keyPrefix: 'landing' });
  const tone = EXAMPLE_TONES[name];

  return (
    <Card as="article" className="overflow-hidden p-0">
      <figure className="relative m-0">
        <ThemedImage
          alt={t(`${name}Alt`)}
          className="block aspect-[1500/1068] w-full object-cover"
          loading="lazy"
          dark={EXAMPLE_IMAGES[name].dark}
          light={EXAMPLE_IMAGES[name].light}
        />
        <span
          aria-hidden
          className={`absolute top-3 left-3 grid size-11 place-items-center rounded-full ${tone.badge}`}
        >
          <tone.Icon aria-hidden className="size-6" />
        </span>
      </figure>
      <div className="flex flex-col gap-2 p-5">
        <Heading className="text-xl font-medium" level={3}>
          {t(`${name}Title`)}
        </Heading>
        <Paragraph tone="muted">{t(`${name}Text`)}</Paragraph>
      </div>
    </Card>
  );
}
