import { resolveDataDirectory } from '../data-directory.ts';
import { buildAddressIndex } from './address-index-build.ts';

// Usage: node build-address-index.js [path/to/extract.osm.pbf]
const pbfPath = process.argv[2];
await buildAddressIndex(resolveDataDirectory(), { pbfPath });
