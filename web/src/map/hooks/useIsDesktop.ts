import { useEffect, useState } from 'react';

const DESKTOP_QUERY = '(min-width: 1024px)';

function canMatchMedia() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function';
}

/** True from the `lg` breakpoint up. Without matchMedia (jsdom, SSR) it reports desktop. */
export function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() =>
    canMatchMedia() ? window.matchMedia(DESKTOP_QUERY).matches : true,
  );

  useEffect(() => {
    if (!canMatchMedia()) {
      return;
    }
    const media = window.matchMedia(DESKTOP_QUERY);
    const update = () => setIsDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return isDesktop;
}
