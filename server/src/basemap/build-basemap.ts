import { resolveDataDirectory } from '../routing/data-directory.ts';
import { buildBasemap } from './basemap-build.ts';

await buildBasemap(resolveDataDirectory());
