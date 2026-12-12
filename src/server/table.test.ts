// @vitest-environment node
import { describe, expect, it } from 'vitest';
import schema from '../../drizzle/0000_tables.sql?raw';
import { randomKey, type Match, type Reply } from '../shared/online';
import type { Action, Seat } from '../engine';
import { localDatabase } from './local';
import { handleTable, table } from './table';

function match(reply: Reply): Match {
  if (reply.kind !== 'playing') throw new Error('No match: ' + reply.kind);
  return reply;
}
function deal(m: Match) {
  const event = m.events.findLast((e) => e.type === 'dealt');
  if (!event) throw new Error('No deal');
  return event.hands[m.human];
}
function move(key: string, m: Match, action: Action) {
  return { key, type: 'move', game: m.game, moves: m.moves, action };
}
function discard(key: string, m: Match) {
  return move(key, m, {
    type: 'discard',
    seat: m.human,
    cards: deal(m).slice(0, 2),
  });
}

function setup() {
  const db = localDatabase(schema);
  const a = randomKey(),
    b = randomKey(),
    c = randomKey(),
    invite = randomKey();
  const find = (key: string, now?: number) =>
    table(db, { key, type: 'find' }, now);
  const sync = (key: string, now?: number, revision = -1) =>
    table(db, { key, type: 'sync', revision }, now);
  const host = () => table(db, { key: a, type: 'host', invite });
  const join = (key: string) => table(db, { key, type: 'join', invite });
  const leave = (key: string) => table(db, { key, type: 'leave' });
  async function pair() {
    await find(a);
    const second = match(await find(b));
    return [match(await sync(a)), second] as const;
  }
  return { db, a, b, c, invite, find, sync, host, join, leave, pair };
}

describe('anonymous matchmaking', () => {
  it('pairs exactly two searchers once even when requests arrive together', async () => {
    const { a, b, c, find, sync, leave } = setup();
    await Promise.all([find(a), find(a), find(b), find(c)]);
    const rows = await Promise.all([sync(a), sync(b), sync(c)]);
    const paired = rows.filter((r) => r.kind === 'playing');
    expect(paired).toHaveLength(2);
    expect(paired.map((p) => p.human).sort()).toEqual([0, 1]);
    expect(rows.filter((r) => r.kind === 'waiting')).toHaveLength(1);
    const host = [a, b, c][
      rows.findIndex((r) => r.kind === 'playing' && r.human === 0)
    ];
    if (!host) throw new Error('No host');
    await leave(host);
    const after = await Promise.all([sync(a), sync(b), sync(c)]);
    expect(after.map((r) => r.kind).sort()).toEqual([
      'closed',
      'left',
      'waiting',
    ]);
  });
  it('does not seat an abandoned search, a cancelled search or a private host', async () => {
    const { a, b, c, find, host, leave, sync } = setup();
    const start = Date.now();
    expect(await host()).toEqual({ kind: 'waiting' });
    expect(await find(b, start)).toEqual({ kind: 'waiting' });
    expect(await find(c, start + 20_000)).toEqual({ kind: 'waiting' });
    expect(await sync(b, start + 21_000)).toEqual({ kind: 'expired' });
    await leave(c);
    expect(await find(b, start + 22_000)).toEqual({ kind: 'waiting' });
    expect(await sync(a, start + 22_000)).toEqual({ kind: 'waiting' });
  });
  it('does not silently put a stale browser back into the public queue', async () => {
    const { a, b, find, sync } = setup();
    await find(a, 0);
    expect(await sync(a, 21_000)).toEqual({ kind: 'expired' });
    expect(await find(b, 22_000)).toEqual({ kind: 'waiting' });
  });
  it('keeps an active search alive and detects an absent player returning', async () => {
    const { a, b, find, sync } = setup();
    await find(a, 0);
    await sync(a, 10_000);
    const m = match(await find(b, 22_000));
    expect(m.away).toBe(false);
    expect(await sync(b, 41_000, m.revision)).toEqual({
      kind: 'unchanged',
      away: true,
    });
    await sync(a, 42_000);
    expect(await sync(b, 43_000, m.revision)).toEqual({
      kind: 'unchanged',
      away: false,
    });
    expect(await sync(a, 100_000_000)).toEqual({ kind: 'expired' });
  });
  it('lets exactly one guest redeem a link and supports retrying from that browser', async () => {
    const { a, b, c, host, join, sync } = setup();
    await host();
    expect(await join(a)).toEqual({ kind: 'waiting' });
    const replies = await Promise.all([join(b), join(c)]);
    expect(replies.map((r) => r.kind).sort()).toEqual([
      'playing',
      'unavailable',
    ]);
    const winner = replies[0].kind === 'playing' ? b : c;
    expect(await join(winner)).toEqual(await sync(winner));
    expect(match(await sync(a)).human).toBe(0);
  });
  it('invalidates a cancelled invitation', async () => {
    const { a, b, host, join, leave } = setup();
    await host();
    await leave(a);
    expect(await join(b)).toEqual({ kind: 'unavailable' });
  });
});

describe('server decisions and privacy', () => {
  it('sends each player their own cards and keeps both the deck and discards private', async () => {
    const { db, a, b, c, pair, sync } = setup();
    const [first, second] = await pair();
    for (const m of [first, second]) {
      const hands = m.events.find((e) => e.type === 'dealt')?.hands;
      expect(hands?.[m.human]).toHaveLength(6);
      expect(hands?.[m.human === 0 ? 1 : 0]).toEqual([]);
      expect(JSON.stringify(m)).not.toMatch(
        /seed|draws|deck|rng|invite|guest|host|actions/i,
      );
    }
    await table(db, discard(a, first));
    const other = match(await sync(b));
    expect(other.events.find((e) => e.type === 'discarded')).toEqual({
      type: 'discarded',
      seat: 0,
      cards: [],
    });
    expect(other.events.some((e) => e.type === 'starter-cut')).toBe(false);
    expect(await sync(c)).toEqual({ kind: 'expired' });
    const contents = await db.prepare('SELECT * FROM tables').first();
    expect(JSON.stringify(contents)).not.toContain(a);
    expect(JSON.stringify(contents)).not.toContain(b);
  });
  it('rejects spoofed seats, unavailable cards, duplicate cards and premature plays', async () => {
    const { db, a, pair, sync } = setup();
    const [first, second] = await pair();
    const [card] = deal(first);
    for (const action of [
      { type: 'discard', seat: 1, cards: deal(second).slice(0, 2) },
      { type: 'discard', seat: 0, cards: deal(second).slice(0, 2) },
      { type: 'discard', seat: 0, cards: [card, card] },
      { type: 'play', seat: 0, card },
      { type: 'play', seat: 0, card: { suit: 'clubs', rank: 20 } },
      { type: 'discard', seat: 0, cards: null },
    ])
      expect(await table(db, { ...discard(a, first), action })).toEqual({
        kind: 'invalid',
      });
    expect(await sync(a)).toEqual(first);
  });
  it('accepts simultaneous Discards once, drops extra input fields and rejects a play out of turn', async () => {
    const { db, a, b, pair, sync } = setup();
    const [first, second] = await pair();
    const one = discard(a, first);
    const two = discard(b, second);
    const cards = deal(first)
      .slice(0, 2)
      .map((card) => ({ ...card, secret: 'do not echo' }));
    await Promise.all([
      table(db, { ...one, action: { ...one.action, cards } }),
      table(db, two),
    ]);
    const updated = match(await sync(a));
    expect(updated.events.filter((e) => e.type === 'discarded')).toHaveLength(
      2,
    );
    expect(updated.events.filter((e) => e.type === 'starter-cut')).toHaveLength(
      1,
    );
    expect(JSON.stringify(updated)).not.toContain('do not echo');
    expect(await table(db, one)).toEqual(updated);
    const seat = updated.toAct ? 1 : 0;
    const waiting = match(await sync(seat === 0 ? a : b));
    const card = deal(waiting)[2];
    if (!card) throw new Error('Missing card');
    expect(
      await table(
        db,
        move(seat === 0 ? a : b, waiting, { type: 'play', seat, card }),
      ),
    ).toEqual({ kind: 'invalid' });
  });
  it.each(['rematch', 'leave'])(
    'plays a complete Game to 121 and agrees on every score before players %s',
    async (after) => {
      const { db, a, b, pair, sync } = setup();
      await pair();
      const keys = [a, b] as const;
      for (let turn = 0; turn < 500; turn++) {
        const left = match(await sync(a));
        const right = match(await sync(b));
        expect(left.events.filter((e) => e.type === 'scored')).toEqual(
          right.events.filter((e) => e.type === 'scored'),
        );
        const result = left.events.find((e) => e.type === 'game-won');
        if (result) {
          expect(result.result.scores[result.result.winner]).toBe(121);
          expect(right.events.at(-1)).toEqual(result);
          if (after === 'leave') {
            await table(db, { type: 'leave', key: a });
            const end = await sync(b);
            expect(end.kind === 'closed' && end.final?.events.at(-1)).toEqual(
              result,
            );
            return;
          }
          const again = (key: string) =>
            table(db, { key, type: 'rematch', game: 1 });
          expect(match(await again(a)).rematch).toBe('sent');
          expect(match(await again(a)).game).toBe(1);
          expect(match(await sync(b)).rematch).toBe('received');
          expect(match(await again(b)).game).toBe(2);
          expect(match(await again(b)).rematch).toBe('none');
          expect(match(await sync(a)).moves).toBe(0);
          return;
        }
        const m = left.toAct ? left : right;
        expect(m.toAct).toBe(true);
        const seat: Seat = m.human;
        const card = m.legal[0];
        const command = card
          ? move(keys[seat], m, { type: 'play', seat, card })
          : discard(keys[seat], m);
        expect((await table(db, command)).kind).toBe('playing');
      }
      throw new Error('Game failed to end');
    },
  );
  it('accepts the GitHub Pages preflight and shares its public queue with the custom domain', async () => {
    const { db, a, b, find } = setup();
    const origin = 'https://shawnflanagan.github.io';
    const url = 'https://cribbage.shawnflanagan.com/api/table';
    const preflight = await handleTable(
      new Request(url, { method: 'OPTIONS', headers: { Origin: origin } }),
      db,
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    await find(a);
    const guest = await handleTable(
      new Request(url, {
        method: 'POST',
        headers: { Origin: origin, 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: b, type: 'find' }),
      }),
      db,
    );
    expect(guest.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    expect(await guest.json()).toMatchObject({ kind: 'playing', human: 1 });
  });
  it('refuses unknown origins, oversized and malformed requests', async () => {
    const { db } = setup();
    const post = (body: string, origin = 'https://example.org') =>
      handleTable(
        new Request('https://example.org/api/table', {
          method: 'POST',
          headers: { Origin: origin, 'Content-Type': 'application/json' },
          body,
        }),
        db,
      );
    expect((await post('{}', 'https://elsewhere.test')).status).toBe(403);
    expect((await post('x'.repeat(2049))).status).toBe(413);
    expect((await post('{')).status).toBe(400);
    expect((await post('{}')).status).toBe(400);
    expect(
      (await post(JSON.stringify({ type: 'find', key: randomKey() }))).status,
    ).toBe(200);
  });
});
