/** Runs `task` for each item one at a time, in order; stops at the first rejection. */
export const forEachSequential = <T>(
  items: readonly T[],
  task: (item: T, index: number) => Promise<unknown>,
): Promise<void> =>
  items.reduce<Promise<void>>(
    (previous, item, index) => previous.then(() => task(item, index).then(() => undefined)),
    Promise.resolve(),
  );

/** Like `Array.map` for async tasks, but runs them one at a time, in order. */
export const mapSequential = async <T, R>(
  items: readonly T[],
  task: (item: T, index: number) => Promise<R>,
): Promise<R[]> => {
  const results: R[] = [];
  await forEachSequential(items, async (item, index) => {
    results.push(await task(item, index));
  });
  return results;
};
