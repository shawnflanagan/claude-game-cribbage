import {
  cardValue,
  fullDeck,
  sameCard,
  scoreShow,
  tallyForPlay,
  type Card,
  type View,
} from '../engine';
import { chooseDiscard, choosePlay } from '../opponent';
import { formatCard } from './cards';
import { combinationName } from './show';
export type Hint = { cards: readonly Card[]; message: string };
export function suggest(view: View): Hint {
  if (view.pegging) {
    const card = choosePlay(view);
    const tally = tallyForPlay(
      view.pegging.sequence.map((p) => p.card),
      card,
    );
    const count = view.pegging.count + cardValue(card);
    const explanation =
      tally.total > 0
        ? tally.combinations.map(combinationName).join(' + ') +
          ' for ' +
          String(tally.total) +
          '.'
        : count < 5
          ? 'They can’t reach 15 next.'
          : view.pegging.legal.length === 1
            ? 'Your only legal play.'
            : 'No immediate points available.';
    return {
      cards: [card],
      message:
        'Play ' +
        formatCard(card) +
        ' for ' +
        String(count) +
        '. ' +
        explanation,
    };
  }
  const cards = chooseDiscard(view);
  const kept = view.hand.filter((c) => !cards.some((d) => sameCard(c, d)));
  const unseen = fullDeck().filter(
    (c) => !view.hand.some((d) => sameCard(c, d)),
  );
  const mean =
    unseen.reduce(
      (sum, starter) =>
        sum + scoreShow({ cards: kept, starter, isCrib: false }).total,
      0,
    ) / unseen.length;
  return {
    cards,
    message:
      'Send ' +
      cards.map(formatCard).join(' and ') +
      '. Your kept hand averages ' +
      mean.toFixed(1) +
      ' points across 46 possible starters.',
  };
}
