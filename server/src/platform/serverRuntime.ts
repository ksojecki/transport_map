import { existsSync, readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { apiPort } from './env.ts';

/** Host, port, local HTTPS and trusted proxies for the Fastify server. */
export function resolveServerRuntime(env: NodeJS.ProcessEnv = process.env) {
  const isProduction = env.NODE_ENV === 'production';
  return {
    host: env.HOST ?? (isProduction ? '0.0.0.0' : 'localhost'),
    port: apiPort(env),
    https: isProduction ? undefined : localHttpsOptions(env),
    trustProxy: parseTrustedProxyRanges(env.TRUST_PROXY),
  };
}

/**
 * Local HTTPS from `HTTPS_KEY_PATH` and `HTTPS_CERT_PATH` (default `.cert/localhost-*.pem`).
 * Without the default files the dev server runs on plain HTTP; explicitly set paths must exist.
 */
export function localHttpsOptions(env: NodeJS.ProcessEnv) {
  const explicit = env.HTTPS_KEY_PATH !== undefined || env.HTTPS_CERT_PATH !== undefined;
  const keyPath = env.HTTPS_KEY_PATH ?? '.cert/localhost-key.pem';
  const certPath = env.HTTPS_CERT_PATH ?? '.cert/localhost-cert.pem';
  if (!existsSync(keyPath) || !existsSync(certPath)) {
    if (explicit) {
      throw new Error(`Missing TLS files: ${keyPath} and ${certPath}.`);
    }
    return undefined;
  }
  return { key: readFileSync(keyPath), cert: readFileSync(certPath) };
}

export function parseTrustedProxyRanges(value: string | undefined): false | string[] {
  if (!value?.trim()) {
    return false;
  }
  const ranges = value
    .split(',')
    .map((range) => range.trim())
    .filter(Boolean);
  if (ranges.length === 0 || ranges.some((range) => !isIpRange(range))) {
    throw new Error('TRUST_PROXY must be a comma-separated list of IP addresses or CIDR ranges.');
  }
  return ranges;
}

function isIpRange(range: string): boolean {
  const [address, prefix, ...extra] = range.split('/');
  const addressType = isIP(address);
  if (extra.length > 0 || addressType === 0) {
    return false;
  }
  if (prefix === undefined) {
    return true;
  }
  if (!/^\d+$/.test(prefix)) {
    return false;
  }
  const maskBits = Number(prefix);
  return maskBits >= 0 && maskBits <= (addressType === 4 ? 32 : 128);
}
