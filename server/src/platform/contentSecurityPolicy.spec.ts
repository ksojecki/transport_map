import { helmetContentSecurityPolicy } from './contentSecurityPolicy.ts';

describe('helmetContentSecurityPolicy', () => {
  it('disables CSP outside production', () => {
    expect(helmetContentSecurityPolicy({ NODE_ENV: 'development' })).toBe(false);
  });

  it('allows only the app origin without Dynatrace settings', () => {
    expect(helmetContentSecurityPolicy({ NODE_ENV: 'production' })).toEqual({
      directives: {
        'img-src': ["'self'", 'data:', 'blob:'],
        'script-src': ["'self'"],
        'connect-src': ["'self'"],
        'upgrade-insecure-requests': null,
      },
    });
  });

  it('adds the configured agent script and beacon origins', () => {
    const policy = helmetContentSecurityPolicy({
      NODE_ENV: 'production',
      DT_RUM_SCRIPT_ORIGIN: 'https://js-cdn.example.com',
      DT_RUM_BEACON_ORIGIN: 'https://*.beacon.example.com',
    });

    expect(policy).toEqual({
      directives: {
        'img-src': ["'self'", 'data:', 'blob:'],
        'script-src': ["'self'", 'https://js-cdn.example.com'],
        'connect-src': ["'self'", 'https://*.beacon.example.com'],
        'upgrade-insecure-requests': null,
      },
    });
  });

  it('rejects a value that is not an HTTPS origin', () => {
    expect(() =>
      helmetContentSecurityPolicy({
        NODE_ENV: 'production',
        DT_RUM_SCRIPT_ORIGIN: "https://js-cdn.example.com 'unsafe-inline'",
      }),
    ).toThrow('DT_RUM_SCRIPT_ORIGIN must be an HTTPS origin');
    expect(() =>
      helmetContentSecurityPolicy({
        NODE_ENV: 'production',
        DT_RUM_BEACON_ORIGIN: 'http://beacon.example.com',
      }),
    ).toThrow('DT_RUM_BEACON_ORIGIN must be an HTTPS origin');
  });
});
