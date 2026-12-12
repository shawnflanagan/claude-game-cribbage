import {
  apply,
  isCard,
  otherSeat,
  replay,
  seatsToAct,
  viewFor,
  withSeat,
  type Action,
  type Card,
  type GameEvent,
  type Seat,
} from '../engine';
import {
  isKey,
  pagesOrigin,
  type Command,
  type Match,
  type Reply,
  type Start,
} from '../shared/online';
import type { Database } from './database';

const DAY = 86_400_000;
const SEARCH_WINDOW = 18_000;
const HEARTBEAT = 6_000;
const AWAY = 30_000;
const invalid = { kind: 'invalid' } as const;

type Row = {
  host: string;
  guest: string | null;
  invite: string | null;
  revision: number;
  updated: number;
  seen0: number;
  seen1: number;
  closed: Seat | null;
  game: string | null;
};
type History = {
  number: number;
  actions: Action[];
  draws: number[];
  rematch: Seat | null;
};

function freshGame(number: number): History {
  return {
    number,
    actions: [],
    draws: Array.from(crypto.getRandomValues(new Uint32Array(512))),
    rematch: null,
  };
}

async function digest(value: string): Promise<string> {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

// Pair with the oldest live search and otherwise queue this player. A second
// request with the same key can neither take another seat nor pair with itself.
// The initial UPDATE and fallback INSERT must commit together.
async function enter(db: Database, key: string, command: Start, now: number) {
  const invite =
    command.type === 'find' ? null : await digest('invite:' + command.invite);
  const statements = [
    db.prepare('DELETE FROM tables WHERE updated < ?').bind(now - DAY),
    db
      .prepare(
        'DELETE FROM tables WHERE guest IS NULL AND invite IS NULL AND seen0 < ?',
      )
      .bind(now - SEARCH_WINDOW),
  ];
  const unused =
    'NOT EXISTS (SELECT 1 FROM tables WHERE host = ? OR guest = ?)';
  if (command.type !== 'host') {
    const target =
      command.type === 'find' ? 'invite IS NULL AND seen0 >= ?' : 'invite = ?';
    statements.push(
      db
        .prepare(
          `UPDATE tables SET guest = ?, revision = revision + 1, updated = ?, seen1 = ?
      WHERE host = (SELECT host FROM tables WHERE ${target} AND guest IS NULL AND closed IS NULL ORDER BY created, host LIMIT 1) AND ${unused}`,
        )
        .bind(key, now, now, invite ?? now - SEARCH_WINDOW, key, key),
    );
  }
  if (command.type !== 'join') {
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO tables (host,invite,created,updated,seen0,game)
      SELECT ?,?,?,?,?,? WHERE ${unused}`,
        )
        .bind(
          key,
          invite,
          now,
          now,
          now,
          JSON.stringify(freshGame(1)),
          key,
          key,
        ),
    );
  }
  await db.batch(statements);
}

// Never return a deck, a seed or hidden cards. Empty arrays represent backs
// until the corresponding cards have been played or counted in the Show.
export function visibleEvents(
  events: readonly GameEvent[],
  seat: Seat,
): GameEvent[] {
  return events.map((event) => {
    switch (event.type) {
      case 'dealt':
        return { ...event, hands: withSeat(event.hands, otherSeat(seat), []) };
      case 'discarded':
        return event.seat === seat ? event : { ...event, cards: [] };
      case 'cut-for-deal':
      case 'starter-cut':
      case 'heels':
      case 'scored':
      case 'card-played':
      case 'tally':
      case 'go':
      case 'sequence-ended':
      case 'pegging-ended':
      case 'show-counted':
      case 'round-ended':
      case 'game-won':
        return event;
    }
  });
}

function cleanCard({ rank, suit }: Card): Card {
  return { rank, suit };
}
function cleanAction(value: unknown, seat: Seat): Action | null {
  if (!value || typeof value !== 'object') return null;
  const a = value as Record<string, unknown>;
  if (a.seat !== seat) return null;
  if (
    a.type === 'discard' &&
    Array.isArray(a.cards) &&
    a.cards.length === 2 &&
    a.cards.every(isCard)
  ) {
    return { type: 'discard', seat, cards: a.cards.map(cleanCard) };
  }
  if (a.type === 'play' && isCard(a.card))
    return { type: 'play', seat, card: cleanCard(a.card) };
  return null;
}

function snapshot(
  history: History,
  seat: Seat,
  revision: number,
  away: boolean,
): Match {
  const result = replay(0, history.actions, { draws: history.draws });
  if (!result.ok) throw new Error('Invalid game history');
  const view = viewFor(result.state, seat);
  return {
    kind: 'playing',
    revision,
    game: history.number,
    human: seat,
    moves: history.actions.filter((a) => a.seat === seat).length,
    events: visibleEvents(result.events, seat),
    toAct: seatsToAct(view).includes(seat),
    legal: view.pegging?.legal ?? [],
    rematch:
      history.rematch === null
        ? 'none'
        : history.rematch === seat
          ? 'sent'
          : 'received',
    away,
  };
}

function advance(
  history: History,
  seat: Seat,
  cmd: Extract<Command, { type: 'move' | 'rematch' }>,
): History | null {
  const result = replay(0, history.actions, { draws: history.draws });
  if (!result.ok) return null;
  if (cmd.type === 'rematch') {
    if (!result.state.result) return null;
    return history.rematch === null
      ? { ...history, rematch: seat }
      : freshGame(history.number + 1);
  }
  const action = cleanAction(cmd.action, seat);
  if (!action) return null;
  // Reserve enough independent draws for the next deal and Starter.
  if (history.draws.length - result.state.rng.state < 64) {
    history.draws.push(...crypto.getRandomValues(new Uint32Array(256)));
  }
  if (!apply(result.state, action).ok) return null;
  history.actions.push(action);
  return history;
}

export async function table(
  db: Database,
  body: unknown,
  now = Date.now(),
): Promise<Reply> {
  if (!body || typeof body !== 'object' || !('key' in body) || !isKey(body.key))
    return invalid;
  const cmd = body as Command & { key: string };
  const key = await digest('seat:' + cmd.key);

  switch (cmd.type) {
    case 'host':
    case 'join':
      if (!isKey(cmd.invite) || cmd.invite === cmd.key) return invalid;
      await enter(db, key, cmd, now);
      break;
    case 'find':
      await enter(db, key, cmd, now);
      break;
    case 'leave':
      await db.batch([
        db
          .prepare('DELETE FROM tables WHERE host = ? AND guest IS NULL')
          .bind(key),
        db
          .prepare(
            `UPDATE tables SET closed = CASE WHEN host=? THEN 0 ELSE 1 END, revision=revision+1
          WHERE (host=? OR guest=?) AND closed IS NULL`,
          )
          .bind(key, key, key),
      ]);
      return { kind: 'left' };
    case 'sync':
    case 'move':
    case 'rematch':
      break;
    default:
      return invalid;
  }
  // Optimistic retries allow simultaneous Discards. A move is stamped with
  // its Game and its author's own action count so retries cannot play twice.
  for (let retry = 0; retry < 4; retry++) {
    const row = await db
      .prepare(
        `SELECT host,guest,invite,revision,updated,seen0,seen1,closed,
      CASE WHEN revision=? THEN NULL ELSE game END AS game FROM tables WHERE host=? OR guest=?`,
      )
      .bind(
        cmd.type === 'sync' && Number.isSafeInteger(cmd.revision)
          ? cmd.revision
          : -1,
        key,
        key,
      )
      .first<Row>();
    if (!row || row.updated < now - DAY)
      return {
        kind:
          cmd.type === 'join' || cmd.type === 'host'
            ? 'unavailable'
            : 'expired',
      };
    const seat = key === row.host ? 0 : 1;
    if (row.closed === seat) return { kind: 'left' };
    if (row.closed !== null) {
      // The winning player might leave before the other browser receives the
      // last move. Keep the result available for the other player to count.
      if (row.game) {
        const final = snapshot(
          JSON.parse(row.game) as History,
          seat,
          row.revision,
          false,
        );
        if (final.events.at(-1)?.type === 'game-won')
          return { kind: 'closed', final };
      }
      return { kind: 'closed' };
    }
    const lastSeen = seat === 0 ? row.seen0 : row.seen1;
    if (
      row.guest === null &&
      row.invite === null &&
      lastSeen < now - SEARCH_WINDOW
    )
      return { kind: 'expired' };
    if (lastSeen <= now - HEARTBEAT) {
      await db
        .prepare(
          `UPDATE tables SET ${seat === 0 ? 'seen0' : 'seen1'}=? WHERE host=?`,
        )
        .bind(now, row.host)
        .run();
    }
    if (row.guest === null) return { kind: 'waiting' };
    const away = (seat === 0 ? row.seen1 : row.seen0) < now - AWAY;
    if (row.game === null) return { kind: 'unchanged', away };
    const history = JSON.parse(row.game) as History;
    if (
      (cmd.type !== 'move' && cmd.type !== 'rematch') ||
      cmd.game !== history.number ||
      (cmd.type === 'rematch' && history.rematch === seat) ||
      (cmd.type === 'move' &&
        cmd.moves !== history.actions.filter((a) => a.seat === seat).length)
    )
      return snapshot(history, seat, row.revision, away);
    const next = advance(history, seat, cmd);
    if (!next) return invalid;
    const result = await db
      .prepare(
        `UPDATE tables SET game=?,updated=?,revision=revision+1
      WHERE host=? AND revision=? AND closed IS NULL`,
      )
      .bind(JSON.stringify(next), now, row.host, row.revision)
      .run();
    if (result.meta.changes === 1)
      return snapshot(next, seat, row.revision + 1, away);
  }
  throw new Error('Table busy');
}

export async function handleTable(
  request: Request,
  db: Database,
): Promise<Response> {
  const origin = request.headers.get('Origin');
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Origin',
  });
  const reply = (value: Reply, status = 200) =>
    Response.json(value, { status, headers });
  if (origin === pagesOrigin) {
    headers.set('Access-Control-Allow-Origin', pagesOrigin);
    headers.set('Access-Control-Allow-Methods', 'POST');
    headers.set('Access-Control-Allow-Headers', 'Content-Type');
    headers.set('Access-Control-Max-Age', '3600');
    if (request.method === 'OPTIONS')
      return new Response(null, { status: 204, headers });
  } else if (origin && origin !== new URL(request.url).origin)
    return reply(invalid, 403);
  if (request.method !== 'POST') return reply(invalid, 405);
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json')
    return reply(invalid, 415);
  if (Number(request.headers.get('Content-Length')) > 2048)
    return reply(invalid, 413);
  const reader = request.body?.getReader();
  if (!reader) return reply(invalid, 400);
  let size = 0;
  const payload = new Uint8Array(2048);
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    if (size + chunk.value.length > payload.length) {
      await reader.cancel();
      return reply(invalid, 413);
    }
    payload.set(chunk.value, size);
    size += chunk.value.length;
  }
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(payload.subarray(0, size)));
  } catch {
    return reply(invalid, 400);
  }
  try {
    const response = await table(db, body);
    return reply(response, response.kind === 'invalid' ? 400 : 200);
  } catch {
    // The client can retry with the same token and move number.
    return reply(invalid, 503);
  }
}
