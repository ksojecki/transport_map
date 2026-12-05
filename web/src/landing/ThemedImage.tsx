import type { ImgHTMLAttributes } from 'react';

import { useDarkScheme } from '../map/hooks/useDarkScheme';

type ThemedImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt'> & {
  alt: string;
  light: string;
  dark: string;
};

export function ThemedImage({ alt, light, dark, ...props }: ThemedImageProps) {
  return <img alt={alt} {...props} src={useDarkScheme() ? dark : light} />;
}
