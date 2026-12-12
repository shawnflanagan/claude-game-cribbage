import type { Action, Card, GameEvent, Seat } from '../engine';

export const endpoint = '/api/table';
export const pagesOrigin = 'https://shawnflanagan.github.io';
export const onlineSite = 'https://cribbage.shawnflanagan.com';
export const isKey = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

export function randomKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

export type Start =
  { type: 'find' } | { type: 'host' | 'join'; invite: string };
export type Command =
  | Start
  | { type: 'sync'; revision: number }
  | { type: 'move'; game: number; moves: number; action: Action }
  | { type: 'rematch'; game: number }
  | { type: 'leave' };

export type Match = {
  kind: 'playing';
  revision: number;
  game: number;
  moves: number;
  human: Seat;
  events: readonly GameEvent[];
  toAct: boolean;
  legal: readonly Card[];
  rematch: 'none' | 'sent' | 'received';
  away: boolean;
};
export type Reply =
  | Match
  | { kind: 'unchanged'; away: boolean }
  | { kind: 'waiting' }
  | { kind: 'closed'; final?: Match }
  | { kind: 'left' | 'expired' | 'unavailable' | 'invalid' };
