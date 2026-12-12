import {
  WINNING_SCORE,
  isCard,
  replay,
  type Action,
  type PerSeat,
  type Seat,
} from '../engine';
import { revealAll, type Session } from './session';

export const STORAGE_KEY = 'cribbage.game';

/**
 * A saved Game: the seed and the Actions, never engine state (ADR 0002),
 * plus the Seat the human sits in and the opponent's randomness so the
 * Computer picks up exactly where it left off.
 */
export type SavedGame = {
  readonly version: 1;
  readonly seed: number;
  /** Distinguishes multiple games with the same deal. Absent in legacy saves. */
  readonly gameId?: string;
  readonly human: Seat;
  readonly opponentRng: number;
  readonly actions: readonly Action[];
  /** Last visible event and steps counted during the show. */
  readonly cursor?: { revealed: number; counted: number };
  /** Starting scores. Older saves start at zero. */
  readonly scores?: PerSeat<number>;
};

export function serialize(session: Session): SavedGame {
  return {
    version: 1,
    seed: session.seed,
    ...(session.gameId ? { gameId: session.gameId } : {}),
    human: session.human,
    opponentRng: session.opponentRng.state,
    actions: session.actions,
    scores: session.startingScores,
    ...(session.gameId !== undefined || session.revealed > 0
      ? { cursor: { revealed: session.revealed, counted: session.counted } }
      : {}),
  };
}

/**
 * Rebuilds a Session from a save by replaying its Actions, with the
 * presentation cursor preserved. Older saves resume fully revealed. A finished Game comes back
 * on its result screen. Returns null for anything that does not replay.
 */
export function restore(saved: unknown): Session | null {
  if (!isSavedGame(saved)) return null;
  const scores = saved.scores ?? [0, 0];
  const replayed = replay(saved.seed, saved.actions, { scores });
  if (!replayed.ok) return null;
  const session: Session = {
    seed: saved.seed,
    ...(saved.gameId ? { gameId: saved.gameId } : {}),
    human: saved.human,
    startingScores: scores,
    engine: replayed.state,
    events: replayed.events,
    actions: saved.actions,
    revealed: 0,
    counted: 0,
    // The initial state is unsigned, while subsequent draws store signed
    // 32-bit values. Preserve either representation exactly on reload.
    opponentRng: { state: saved.opponentRng },
  };
  if (saved.cursor === undefined) return revealAll(session);
  const { revealed, counted } = saved.cursor;
  if (revealed > session.events.length || revealed < 0 || counted < 0)
    return null;
  const last = session.events
    .slice(0, revealed)
    .findLast((e) => e.type !== 'scored' && e.type !== 'round-ended');
  if (
    counted >
    (last?.type === 'show-counted' ? last.tally.combinations.length : 0)
  )
    return null;
  return { ...session, revealed, counted };
}

export function saveGame(storage: Storage, session: Session): void {
  writeItem(storage, STORAGE_KEY, serialize(session));
}

export function loadGame(storage: Storage): Session | null {
  const saved = readItem(storage, STORAGE_KEY);
  return saved === null ? null : restore(saved);
}

export function clearGame(storage: Storage): void {
  removeItem(storage, STORAGE_KEY);
}

/**
 * Browser storage as a place to keep JSON, where every failure (blocked
 * storage, a full quota, unreadable contents) means "nothing there".
 */
export function writeItem(storage: Storage, key: string, value: unknown): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // A browser that blocks storage still gets to play.
  }
}

export function readItem(storage: Storage, key: string): unknown {
  try {
    const raw = storage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function removeItem(storage: Storage, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // Nothing to do; there was nothing readable to clear either.
  }
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isScores(value: unknown): value is PerSeat<number> {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every(
      (n: unknown) =>
        typeof n === 'number' &&
        Number.isInteger(n) &&
        n >= 0 &&
        n < WINNING_SCORE,
    )
  );
}

function isSeat(value: unknown): value is Seat {
  return value === 0 || value === 1;
}

function isAction(value: unknown): value is Action {
  if (!isObject(value) || !isSeat(value.seat)) return false;
  if (value.type === 'play') return isCard(value.card);
  if (value.type === 'discard') {
    return Array.isArray(value.cards) && value.cards.every(isCard);
  }
  return false;
}

function isSavedGame(value: unknown): value is SavedGame {
  return (
    isObject(value) &&
    value.version === 1 &&
    Number.isSafeInteger(value.seed) &&
    (value.gameId === undefined ||
      (typeof value.gameId === 'string' &&
        /^[a-f0-9]{32}$/.test(value.gameId))) &&
    isSeat(value.human) &&
    typeof value.opponentRng === 'number' &&
    Number.isInteger(value.opponentRng) &&
    value.opponentRng >= -0x80000000 &&
    value.opponentRng <= 0xffffffff &&
    (value.cursor === undefined ||
      (isObject(value.cursor) &&
        Number.isSafeInteger(value.cursor.revealed) &&
        Number.isSafeInteger(value.cursor.counted))) &&
    Array.isArray(value.actions) &&
    value.actions.every(isAction) &&
    (value.scores === undefined || isScores(value.scores))
  );
}
