export async function runSequentially<T, R>(
  items: readonly T[],
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  const runAt = async (index: number): Promise<void> => {
    if (index >= items.length) {
      return;
    }
    const item = items[index];
    if (item !== undefined) {
      results.push(await fn(item, index));
    }
    await runAt(index + 1);
  };
  await runAt(0);
  return results;
}
