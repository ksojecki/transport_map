import { mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { eachInOrder } from './sequence.ts';

/** Moves the staged database and store into place, restoring the previous files on failure. */
export async function publish(
  stage: string,
  target: string,
  storeTarget: string,
  benchmarksTarget: string,
): Promise<void> {
  const backup = join(stage, 'previous');
  await mkdir(backup);
  const replacements = [
    [join(stage, 'gtfs.sqlite'), target] as const,
    [join(stage, 'timetable.bin'), storeTarget] as const,
    [join(stage, 'access-benchmarks.json'), benchmarksTarget] as const,
  ];
  const movedOld: string[] = [];
  const movedNew: string[] = [];
  try {
    await eachInOrder(replacements, async ([, destination], i) => {
      try {
        await rename(destination, join(backup, String(i)));
        movedOld[i] = join(backup, String(i));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
          throw error;
        }
      }
    });
    await eachInOrder(replacements, async ([source, destination], i) => {
      await rename(source, destination);
      movedNew[i] = destination;
    });
  } catch (error) {
    await eachInOrder(movedNew.toReversed(), (destination) =>
      rm(destination, { recursive: true, force: true }),
    );
    await eachInOrder(replacements, async ([, destination], i) => {
      if (movedOld[i]) {
        await rename(movedOld[i], destination);
      }
    });
    throw error;
  }
}
