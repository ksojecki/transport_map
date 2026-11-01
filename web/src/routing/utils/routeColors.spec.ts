import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ROUTE_COLORS } from './routeColors';

const stylesheet = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), '../../styles.css'),
  'utf8',
);
const themeBlock = /@theme\s*\{([^}]*)\}/.exec(stylesheet)?.[1] ?? '';

describe('ROUTE_COLORS', () => {
  it.each(Object.entries(ROUTE_COLORS))(
    '%s is defined as a theme token in styles.css',
    (_, hex) => {
      expect(themeBlock.toLowerCase()).toContain(hex.toLowerCase());
    },
  );
});
