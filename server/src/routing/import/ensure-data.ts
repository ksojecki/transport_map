import { resolveDataDirectory } from '../data-directory.ts';
import { ensureData } from './ensure.ts';

await ensureData(resolveDataDirectory(), async () => {
  const { main } = await import('./setup.ts');
  await main();
});
