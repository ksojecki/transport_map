import { useEffect, useState } from 'react';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function canMatchMedia() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function';
}

function isDark() {
  const theme = document.documentElement.getAttribute('data-theme');
  if (theme) {
    return theme.endsWith('-dark');
  }
  return canMatchMedia() && window.matchMedia(DARK_QUERY).matches;
}

/** True when `<html data-theme>` names a dark theme, or when it is unset and the system prefers dark. */
export function useDarkScheme(): boolean {
  const [dark, setDark] = useState(isDark);

  useEffect(() => {
    const update = () => setDark(isDark());
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    const media = canMatchMedia() ? window.matchMedia(DARK_QUERY) : null;
    media?.addEventListener('change', update);
    return () => {
      observer.disconnect();
      media?.removeEventListener('change', update);
    };
  }, []);

  return dark;
}
