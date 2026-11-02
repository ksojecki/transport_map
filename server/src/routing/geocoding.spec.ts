import { assert, test } from 'vitest';
import { rankExplicitLocality } from './geocoding.ts';

const results = [
  { address: 'Jana z Kolna 1, Pruszcz Gdański', locality: { city: 'Pruszcz Gdański' } },
  { address: 'Jana z Kolna 1, Gdańsk', locality: { city: 'Gdańsk' } },
];

test('keeps nearby municipalities and ranks the explicitly requested locality', () => {
  assert.deepEqual(
    rankExplicitLocality('Jana z Kolna 1, Gdansk', results).map(({ address }) => address),
    ['Jana z Kolna 1, Gdańsk', 'Jana z Kolna 1, Pruszcz Gdański'],
  );
  assert.deepEqual(rankExplicitLocality('Jana z Kolna 1', results), results);
});
