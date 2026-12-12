import { it, expect } from 'vitest';
import { viewFor, newGame, apply, sameCard } from '../engine';
import { suggest } from './hint';
it('suggests a legal discard and play from a seat’s view without changing game state', () => {
  const { state } = newGame(1);
  const view = viewFor(state, 0);
  const hint = suggest(view);
  expect(hint.cards).toHaveLength(2);
  expect(hint.message).toContain('46 possible starters');
  const first = apply(state, { type: 'discard', seat: 0, cards: hint.cards });
  if (!first.ok) throw Error(first.violation);
  const second = apply(first.state, {
    type: 'discard',
    seat: 1,
    cards: suggest(viewFor(first.state, 1)).cards,
  });
  if (!second.ok) throw Error(second.violation);
  const next = viewFor(second.state, second.state.pegging?.turn ?? 0);
  const [card] = suggest(next).cards;
  expect(next.pegging?.legal.some((c) => card && sameCard(card, c))).toBe(true);
  expect(view.hand).toHaveLength(6);
});
