// The storage key must match projectConfig.themeStorageKey.
try {
  const stored = localStorage.getItem('transport-heat-map-theme');
  const theme = { dark: 'roadsign-dark', light: 'roadsign' }[stored];
  if (theme) {
    document.documentElement.dataset.theme = theme;
  }
} catch {
  // Storage can be blocked; fall back to the system scheme.
}
