import { resolveDataDirectory } from '../data-directory.ts';
import { ensureAddressIndex } from './address-index-ensure.ts';

await ensureAddressIndex(resolveDataDirectory());
