import Fastify from 'fastify';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  localHttpsOptions,
  parseTrustedProxyRanges,
  resolveServerRuntime,
} from './serverRuntime.ts';

describe('production server runtime', () => {
  it('uses HTTP, the configured host and port, and no proxy trust unless configured', () => {
    const runtime = resolveServerRuntime({
      NODE_ENV: 'production',
      PORT: '4312',
    });

    expect(runtime).toMatchObject({
      host: '0.0.0.0',
      port: 4312,
      https: undefined,
      trustProxy: false,
    });
  });

  it('keeps local HTTPS enabled during development', () => {
    const directory = mkdtempSync(join(tmpdir(), 'runtime-tls-'));
    const keyPath = join(directory, 'key.pem');
    const certPath = join(directory, 'cert.pem');
    writeFileSync(keyPath, 'test-key');
    writeFileSync(certPath, 'test-cert');

    try {
      const runtime = resolveServerRuntime({
        NODE_ENV: 'development',
        PORT: '4312',
        HTTPS_KEY_PATH: keyPath,
        HTTPS_CERT_PATH: certPath,
      });

      expect(runtime.host).toBe('localhost');
      expect(runtime.port).toBe(4312);
      expect(runtime.https?.key).toEqual(Buffer.from('test-key'));
      expect(runtime.https?.cert).toEqual(Buffer.from('test-cert'));
      expect(runtime.trustProxy).toBe(false);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('trusts only explicitly configured IP addresses and CIDR ranges', () => {
    expect(parseTrustedProxyRanges('10.0.0.2, 10.1.0.0/16')).toEqual(['10.0.0.2', '10.1.0.0/16']);
    expect(() => parseTrustedProxyRanges('1')).toThrow(/IP addresses or CIDR/);
  });

  it('ignores forged forwarded headers from an untrusted source', async () => {
    const runtime = resolveServerRuntime({
      NODE_ENV: 'production',
      PORT: '4312',
      TRUST_PROXY: '10.0.0.0/8',
    });
    const app = Fastify({ trustProxy: runtime.trustProxy });
    app.get('/request', (request) => ({
      protocol: request.protocol,
      hostname: request.hostname,
      ip: request.ip,
    }));

    try {
      const response = await app.inject({
        url: '/request',
        remoteAddress: '192.0.2.20',
        headers: {
          host: 'actual.example.test',
          'x-forwarded-proto': 'https',
          'x-forwarded-host': 'forged.example.test',
          'x-forwarded-for': '203.0.113.10',
        },
      });
      expect(response.json()).toEqual({
        protocol: 'http',
        hostname: 'actual.example.test',
        ip: '192.0.2.20',
      });
    } finally {
      await app.close();
    }
  });

  it('uses forwarded request details only when the source is a trusted proxy', async () => {
    const runtime = resolveServerRuntime({
      NODE_ENV: 'production',
      TRUST_PROXY: '10.0.0.0/8',
    });
    const app = Fastify({ trustProxy: runtime.trustProxy });
    app.get('/request', (request) => ({
      protocol: request.protocol,
      hostname: request.hostname,
      ip: request.ip,
    }));

    try {
      const response = await app.inject({
        url: '/request',
        remoteAddress: '10.0.0.2',
        headers: {
          host: 'actual.example.test',
          'x-forwarded-proto': 'https',
          'x-forwarded-host': 'proxy.example.test',
          'x-forwarded-for': '203.0.113.20',
        },
      });
      expect(response.json()).toEqual({
        protocol: 'https',
        hostname: 'proxy.example.test',
        ip: '203.0.113.20',
      });
    } finally {
      await app.close();
    }
  });

  it('rejects invalid deployment ports', () => {
    expect(() => resolveServerRuntime({ NODE_ENV: 'production', PORT: '0' })).toThrow(
      /PORT must be an integer/,
    );
  });
});

describe('local HTTPS', () => {
  it('falls back to HTTP when the default certificate files are missing', () => {
    expect(localHttpsOptions({ NODE_ENV: 'development' })).toBeUndefined();
  });

  it('fails when explicitly set certificate files are missing', () => {
    expect(() => localHttpsOptions({ HTTPS_KEY_PATH: '/missing/key.pem' })).toThrow(
      'Missing TLS files',
    );
  });

  it('defaults the port to 3300', () => {
    expect(resolveServerRuntime({ NODE_ENV: 'production' }).port).toBe(3300);
  });
});
