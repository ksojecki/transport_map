/**
 * Helmet `contentSecurityPolicy` option.
 * Disabled outside production: the Vite dev server needs an inline preamble and an HMR websocket.
 * In production the Dynatrace agent origins come from `DT_RUM_SCRIPT_ORIGIN` and `DT_RUM_BEACON_ORIGIN`;
 * without them the policy allows only the app's own origin.
 */
export function helmetContentSecurityPolicy(
  env: NodeJS.ProcessEnv = process.env,
): false | { directives: Record<string, string[] | null> } {
  if (env.NODE_ENV !== 'production') {
    return false;
  }
  return {
    directives: {
      'img-src': ["'self'", 'data:', 'blob:'],
      'script-src': ["'self'", ...originList(env.DT_RUM_SCRIPT_ORIGIN, 'DT_RUM_SCRIPT_ORIGIN')],
      'connect-src': ["'self'", ...originList(env.DT_RUM_BEACON_ORIGIN, 'DT_RUM_BEACON_ORIGIN')],
      'upgrade-insecure-requests': null,
    },
  };
}

// An HTTPS origin, optionally with a leading `*.` wildcard host, and nothing else.
const ORIGIN_PATTERN = /^https:\/\/(\*\.)?[a-z0-9.-]+(:\d+)?$/i;

function originList(value: string | undefined, name: string): string[] {
  const origin = value?.trim();
  if (!origin) {
    return [];
  }
  if (!ORIGIN_PATTERN.test(origin)) {
    throw new Error(`${name} must be an HTTPS origin such as https://js-cdn.example.com`);
  }
  return [origin];
}
