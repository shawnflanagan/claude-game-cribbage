import { expect, it } from 'vitest';
import { makeTally } from '../engine';
import { summarize } from './summary';
it('credits hands, cribs, heels and pegging, capping the final move at the game hole', () => {
  const tally = makeTally([{ kind: 'fifteen', points: 2, cards: [] }]);
  const result = summarize(
    [
      { type: 'heels', seat: 1, tally },
      { type: 'scored', seat: 1, scores: [117, 111], points: 2 },
      { type: 'tally', seat: 0, tally },
      { type: 'scored', seat: 0, scores: [119, 111], points: 2 },
      { type: 'show-counted', seat: 1, tally, source: 'hand', cards: [] },
      { type: 'scored', seat: 1, scores: [119, 113], points: 2 },
      { type: 'show-counted', seat: 1, tally, source: 'crib', cards: [] },
      { type: 'scored', seat: 1, scores: [119, 115], points: 2 },
      { type: 'tally', seat: 0, tally: { total: 3, combinations: [] } },
      { type: 'scored', seat: 0, scores: [121, 115], points: 3 },
    ],
    [117, 109],
  );
  expect(result).toEqual({
    Pegging: [4, 0],
    Heels: [0, 2],
    Hands: [0, 2],
    Cribs: [0, 2],
  });
});
