import type { GameEvent, PerSeat } from '../engine';
export type Summary = Record<
  'Pegging' | 'Hands' | 'Cribs' | 'Heels',
  PerSeat<number>
>;
// Only points that moved a peg count toward the final 121. The log still
// lists every combination, including any excess on the winning hand.
export function summarize(
  events: readonly GameEvent[],
  start: PerSeat<number>,
): Summary {
  const totals = {
    Pegging: [0, 0],
    Hands: [0, 0],
    Cribs: [0, 0],
    Heels: [0, 0],
  } satisfies Summary;
  let scores = start;
  let category: keyof Summary = 'Pegging';
  for (const event of events) {
    if (event.type === 'tally') category = 'Pegging';
    if (event.type === 'show-counted')
      category = event.source === 'crib' ? 'Cribs' : 'Hands';
    if (event.type === 'heels') category = 'Heels';
    if (event.type === 'scored') {
      totals[category][event.seat] +=
        event.scores[event.seat] - scores[event.seat];
      scores = event.scores;
    }
  }
  return totals;
}
