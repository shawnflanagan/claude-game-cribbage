import {
  apply,
  createRng,
  newGame,
  otherSeat,
  sameCard,
  seatsToAct,
  viewFor,
  withSeat,
  type Action,
  type Card,
  type GameEvent,
  type GameResult,
  type GameState,
  type NewGameOptions,
  type PerSeat,
  type PlayedCard,
  type Rng,
  type Seat,
  type ShowCounted,
  type Tally,
} from '../engine';
import type { Opponent } from '../opponent';

/**
 * One Game as the UI holds it. The engine runs ahead the moment a decision
 * lands; the presentation cursor `revealed` walks the Events behind it so
 * the table catches up at a human pace (ADR 0003).
 */
export type Session = {
  /** Kept so the Game can be saved and replayed (ADR 0002). */
  readonly seed: number;
  /** Distinguishes multiple games with the same deal. Absent in legacy saves. */
  readonly gameId?: string;
  readonly human: Seat;
  /** Where the scores began: zero, or a handicap. Replayed with the seed. */
  readonly startingScores: PerSeat<number>;
  readonly engine: GameState;
  readonly events: readonly GameEvent[];
  /** Every accepted Action so far: with the seed, the whole Game (ADR 0002). */
  readonly actions: readonly Action[];
  readonly revealed: number;
  /**
   * How many Combinations of the latest revealed Show count have been counted
   * out so far: the cursor's position inside that one Event (ADR 0003).
   */
  readonly counted: number;
  readonly opponentRng: Rng;
};

/** Online players receive only this part, with the other hand redacted. */
export type Timeline = Pick<
  Session,
  'human' | 'startingScores' | 'events' | 'revealed' | 'counted'
>;

export function startSession(
  seed: number,
  human: Seat = 0,
  options: NewGameOptions = {},
): Session {
  const { state, events } = newGame(seed, options);
  return {
    seed,
    human,
    startingScores: options.scores ?? [0, 0],
    engine: state,
    events,
    actions: [],
    revealed: 0,
    counted: 0,
    // The opponent's stream is derived from the seed so a Game replays.
    opponentRng: createRng(seed ^ 0x5eed),
  };
}

/** Applies the human's Action. A refused Action leaves the session as is. */
export function humanAct(session: Session, action: Action): Session {
  const result = apply(session.engine, action);
  if (!result.ok) return session;
  return {
    ...session,
    engine: result.state,
    events: [...session.events, ...result.events],
    actions: [...session.actions, action],
  };
}

/** Whether the engine is waiting on the Computer's Seat. */
export function computerToAct(session: Session): boolean {
  const computer = otherSeat(session.human);
  return seatsToAct(viewFor(session.engine, computer)).includes(computer);
}

/** Lets the Computer act if the engine is waiting on it; null when not. */
export function computerAct(
  session: Session,
  opponent: Opponent,
): Session | null {
  if (!computerToAct(session)) return null;
  const computer = otherSeat(session.human);
  const choice = opponent(
    viewFor(session.engine, computer),
    session.opponentRng,
  );
  const result = apply(session.engine, choice.value);
  if (!result.ok) return null;
  return {
    ...session,
    engine: result.state,
    events: [...session.events, ...result.events],
    actions: [...session.actions, choice.value],
    opponentRng: choice.rng,
  };
}

/**
 * One step of the presentation cursor: the next Combination of a Show count
 * still being counted out, otherwise the next Event.
 */
export function reveal<T extends Timeline>(session: T): T {
  if (session.counted < combinationsToCount(session)) {
    return { ...session, counted: session.counted + 1 };
  }
  const next = session.events[session.revealed];
  if (next === undefined) return session;
  // Bookkeeping rides along with the Show count it follows, which stays counted.
  const counted = isBookkeeping(next) ? session.counted : 0;
  return { ...session, revealed: session.revealed + 1, counted };
}

export function revealAll(session: Session): Session {
  const revealed = session.events.length;
  return {
    ...session,
    revealed,
    counted: combinationsToCount({ ...session, revealed }),
  };
}

/** How many Combinations the latest visible Show count has to count out. */
function combinationsToCount(session: Timeline): number {
  const last = lastVisible(session);
  return last?.type === 'show-counted' ? last.tally.combinations.length : 0;
}

export function caughtUp(session: Timeline): boolean {
  return session.revealed >= session.events.length;
}

export type Pause =
  { kind: 'idle' } | { kind: 'after'; ms: number } | { kind: 'continue' };

export const COMPUTER_MOVE_MS = 600;
/** Between Combinations while a Show count is counted out. */
export const SHOW_STEP_MS = 700;
/** A Pegging Tally stays lit this long before the next card. */
export const TALLY_LINGER_MS = 1000;
/** The cut cards stay up this long, with the Dealer announced, before the deal. */
export const CUT_LINGER_MS = COMPUTER_MOVE_MS + 1500;

/** Events nobody sees on their own: they ride along with the one before. */
function isBookkeeping(event: GameEvent): boolean {
  return event.type === 'scored' || event.type === 'round-ended';
}

/**
 * How the next unrevealed Event should arrive: after a delay so the human
 * can follow the Computer, at once for the human's own doings, or only when
 * they press Continue after reading a Show count.
 */
export function nextPause(session: Timeline): Pause {
  if (session.counted < combinationsToCount(session)) {
    return { kind: 'after', ms: SHOW_STEP_MS };
  }
  const next = session.events[session.revealed];
  if (next === undefined) return { kind: 'idle' };
  if (isBookkeeping(next)) return { kind: 'after', ms: 0 };
  const last = lastVisible(session);
  if (last?.type === 'show-counted') return { kind: 'continue' };
  if (last?.type === 'tally') return { kind: 'after', ms: TALLY_LINGER_MS };
  if (last?.type === 'cut-for-deal' && next.type === 'dealt') {
    return { kind: 'after', ms: CUT_LINGER_MS };
  }
  return { kind: 'after', ms: delayBefore(next, session.human) };
}

/** The most recent revealed Event that a person would notice. */
function lastVisible(session: Timeline): GameEvent | undefined {
  for (let i = session.revealed - 1; i >= 0; i--) {
    const event = session.events[i];
    if (event !== undefined && !isBookkeeping(event)) return event;
  }
  return undefined;
}

function delayBefore(event: GameEvent, human: Seat): number {
  switch (event.type) {
    case 'card-played':
    case 'discarded':
      return event.seat === human ? 0 : COMPUTER_MOVE_MS;
    case 'go':
      return event.seat === human ? COMPUTER_MOVE_MS / 2 : COMPUTER_MOVE_MS;
    case 'tally':
      return COMPUTER_MOVE_MS / 2;
    case 'cut-for-deal':
    case 'dealt':
    case 'starter-cut':
    case 'heels':
    case 'show-counted':
      return COMPUTER_MOVE_MS;
    case 'sequence-ended':
    case 'pegging-ended':
      return COMPUTER_MOVE_MS / 2;
    case 'scored':
    case 'round-ended':
    case 'game-won':
      return 0;
  }
}

export type Stage = 'cutting' | 'discarding' | 'pegging' | 'show' | 'over';

export type LastTally = {
  readonly seat: Seat;
  readonly tally: Tally;
  readonly source: 'pegging' | 'heels' | 'hand' | 'crib';
};

/** What the table shows: a fold over the revealed Events. */
export type TableModel = {
  readonly stage: Stage;
  readonly round: number;
  readonly dealer: Seat | null;
  readonly cuts: PerSeat<Card> | null;
  readonly scores: PerSeat<number>;
  /** Each player’s score before their own latest tally: where the back pegs sit. */
  readonly previousScores: PerSeat<number>;
  /** Cards each Seat still holds at this point of the presentation. */
  readonly hands: PerSeat<readonly Card[]>;
  /** Counts of backs when the other player's cards are kept on the server. */
  readonly hidden?: { seat: Seat; handSize: number; discardSize: number };
  /** The four cards each Seat kept for the Show, known once the Starter is cut. */
  readonly kept: PerSeat<readonly Card[]>;
  /** What each Seat sent to the Crib; the Computer's are never shown face up. */
  readonly discards: PerSeat<readonly Card[]>;
  /** The Crib's cards, once the Show reveals them. */
  readonly crib: readonly Card[] | null;
  readonly starter: Card | null;
  readonly sequence: readonly PlayedCard[];
  readonly count: number;
  /** The cards each Seat played in earlier sequences this Round, face down. */
  readonly playedPile: PerSeat<readonly Card[]>;
  readonly saidGo: Seat | null;
  readonly lastTally: LastTally | null;
  readonly shows: readonly ShowCounted[];
  /** Combinations of the latest Show count counted out so far. */
  readonly counted: number;
  readonly result: GameResult | null;
};

const EMPTY: TableModel = {
  stage: 'cutting',
  round: 0,
  dealer: null,
  cuts: null,
  scores: [0, 0],
  previousScores: [0, 0],
  hands: [[], []],
  kept: [[], []],
  discards: [[], []],
  crib: null,
  starter: null,
  sequence: [],
  count: 0,
  playedPile: [[], []],
  saidGo: null,
  lastTally: null,
  shows: [],
  counted: 0,
  result: null,
};

export function present(session: Timeline): TableModel {
  const model = session.events.slice(0, session.revealed).reduce(step, {
    ...EMPTY,
    scores: session.startingScores,
    previousScores: session.startingScores,
  });
  return { ...model, counted: session.counted };
}

function without(
  hands: PerSeat<readonly Card[]>,
  seat: Seat,
  cards: readonly Card[],
): PerSeat<readonly Card[]> {
  const kept = hands[seat].filter((c) => !cards.some((d) => sameCard(c, d)));
  return withSeat(hands, seat, kept);
}

/**
 * The Count resets: the sequence goes face down onto each Seat's pile. The
 * engine ends a sequence with exactly one of sequence-ended or pegging-ended,
 * so sweeping on both never counts a card twice.
 */
function swept(model: TableModel): TableModel {
  const playedPile = model.sequence.reduce(
    (piles, played) =>
      withSeat(piles, played.seat, [...piles[played.seat], played.card]),
    model.playedPile,
  );
  return {
    ...model,
    sequence: [],
    count: 0,
    playedPile,
    lastTally: withoutPeggingTally(model.lastTally),
  };
}

function withoutPeggingTally(tally: LastTally | null): LastTally | null {
  return tally?.source === 'pegging' ? null : tally;
}

function hiddenHand(hands: TableModel['hands']): Pick<TableModel, 'hidden'> {
  const seat = hands[0].length === 0 ? 0 : hands[1].length === 0 ? 1 : null;
  return seat === null ? {} : { hidden: { seat, handSize: 6, discardSize: 0 } };
}

function step(model: TableModel, event: GameEvent): TableModel {
  switch (event.type) {
    case 'cut-for-deal':
      return {
        ...model,
        stage: 'cutting',
        cuts: event.cuts,
        dealer: event.dealer,
      };
    case 'dealt':
      return {
        ...EMPTY,
        stage: 'discarding',
        scores: model.scores,
        previousScores: model.previousScores,
        round: event.round,
        dealer: event.dealer,
        hands: event.hands,
        ...hiddenHand(event.hands),
      };
    case 'discarded':
      return {
        ...model,
        hands: without(model.hands, event.seat, event.cards),
        ...(model.hidden?.seat === event.seat
          ? { hidden: { seat: event.seat, handSize: 4, discardSize: 2 } }
          : {}),
        discards: withSeat(model.discards, event.seat, event.cards),
      };
    case 'starter-cut':
      return {
        ...model,
        stage: 'pegging',
        starter: event.card,
        kept: model.hands,
      };
    case 'heels':
      return {
        ...model,
        lastTally: { seat: event.seat, tally: event.tally, source: 'heels' },
      };
    case 'card-played':
      return {
        ...model,
        hands: without(model.hands, event.seat, [event.card]),
        ...(model.hidden?.seat === event.seat
          ? { hidden: { ...model.hidden, handSize: model.hidden.handSize - 1 } }
          : {}),
        sequence: [...model.sequence, { seat: event.seat, card: event.card }],
        count: event.count,
        // A Pegging Tally belongs to the card before this one.
        lastTally: null,
      };
    case 'tally':
      return {
        ...model,
        lastTally: { seat: event.seat, tally: event.tally, source: 'pegging' },
      };
    case 'go':
      return { ...model, saidGo: event.seat };
    case 'sequence-ended':
      return { ...swept(model), saidGo: null };
    case 'pegging-ended':
      return { ...swept(model), stage: 'show', saidGo: null };
    case 'show-counted':
      return {
        ...model,
        shows: [...model.shows, event],
        kept:
          event.source === 'hand'
            ? withSeat(model.kept, event.seat, event.cards)
            : model.kept,
        crib: event.source === 'crib' ? event.cards : model.crib,
        lastTally: {
          seat: event.seat,
          tally: event.tally,
          source: event.source,
        },
      };
    case 'scored':
      return {
        ...model,
        scores: event.scores,
        previousScores: withSeat(
          model.previousScores,
          event.seat,
          model.scores[event.seat],
        ),
      };
    case 'round-ended':
      return model;
    case 'game-won':
      return { ...model, stage: 'over', result: event.result };
  }
}
