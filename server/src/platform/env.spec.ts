import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { apiPort, envFilePaths, loadEnv, serviceVersion } from './env.ts';

describe('env', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'thm-env-'));
    mkdirSync(join(root, 'server'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function paths() {
    return envFilePaths({ repository: `${root}/`, server: `${join(root, 'server')}/` });
  }

  it('loads the repository root before the server package and keeps shell values', () => {
    writeFileSync(join(root, '.env'), 'A=root\nB=root\nC=root\n');
    writeFileSync(join(root, '.env.local'), 'B=root-local\n');
    writeFileSync(join(root, 'server', '.env'), 'C=server\n');
    const env: NodeJS.ProcessEnv = { A: 'shell' };

    loadEnv(paths(), env);

    expect(env).toEqual({ A: 'shell', B: 'root-local', C: 'server' });
  });

  it('works with no env files', () => {
    const env: NodeJS.ProcessEnv = {};
    loadEnv(paths(), env);
    expect(env).toEqual({});
  });

  it('defaults the API port to 3300 and validates PORT', () => {
    expect(apiPort({})).toBe(3300);
    expect(apiPort({ PORT: '3000' })).toBe(3000);
    expect(() => apiPort({ PORT: 'x' })).toThrow('PORT must be an integer');
  });

  it('reads the server package version', () => {
    expect(serviceVersion()).toMatch(/^\d+\.\d+\.\d+/);
  });
});
