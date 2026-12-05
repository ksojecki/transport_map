import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { DEV_PORTS } from '@ksojecki/transport-heat-map-shared';

/** OpenTelemetry `service.name` and the pino logger name. */
export const SERVICE_NAME = 'transport-heat-map';

// src/platform and dist/platform both sit two levels below the server package.
const serverRoot = fileURLToPath(new URL('../../', import.meta.url));
const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));

/** Env files in load order; a later file overrides an earlier one, and the shell overrides them all. */
export function envFilePaths(
  roots: { repository: string; server: string } = {
    repository: repositoryRoot,
    server: serverRoot,
  },
): string[] {
  return [
    `${roots.repository}.env`,
    `${roots.repository}.env.local`,
    `${roots.server}.env`,
    `${roots.server}.env.local`,
  ];
}

let loaded = false;

/** Loads the env files once. Variables already set in the shell keep their values. */
export function loadEnv(
  paths: string[] = envFilePaths(),
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (loaded && env === process.env) {
    return;
  }
  const fromFiles: Record<string, string> = {};
  for (const path of paths) {
    if (existsSync(path)) {
      Object.assign(fromFiles, dotenv.parse(readFileSync(path)));
    }
  }
  for (const [key, value] of Object.entries(fromFiles)) {
    env[key] ??= value;
  }
  if (env === process.env) {
    loaded = true;
  }
}

/** API port: `PORT`, else 3300. */
export function apiPort(env: NodeJS.ProcessEnv = process.env): number {
  return readPort(env.PORT, DEV_PORTS.api);
}

function readPort(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  return port;
}

/** The server package version, reported as OpenTelemetry `service.version`. */
export function serviceVersion(): string {
  const manifest = JSON.parse(readFileSync(`${serverRoot}package.json`, 'utf8')) as {
    version?: unknown;
  };
  return typeof manifest.version === 'string' ? manifest.version : '0.0.0';
}
