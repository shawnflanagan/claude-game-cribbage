import { useEffect, useState } from 'react';
import type { Action } from '../engine';
import {
  endpoint,
  onlineSite,
  pagesOrigin,
  isKey,
  randomKey,
  type Command,
  type Match,
  type Reply,
  type Start,
} from '../shared/online';
import { isObject, readItem, removeItem, writeItem } from './storage';
import { caughtUp, nextPause, reveal, type Timeline } from './session';
import { withMotion } from './motion';

const api = (location.origin === pagesOrigin ? onlineSite : '') + endpoint;
const ROOM = 'cribbage.online';
const CURSOR = 'cribbage.online.cursor';
type Ticket = { key: string; start: Start };
type Connection = {
  ticket: Ticket;
  phase:
    | 'connecting'
    | 'waiting'
    | 'playing'
    | 'unavailable'
    | 'closed'
    | 'expired'
    | 'invalid';
  match: Match | null;
  pending: Command | null;
  failures: number;
};
type Cursor = { key: string; game: number; revealed: number; counted: number };

function connecting(ticket: Ticket, resume = false): Connection {
  return {
    ticket,
    match: null,
    phase: 'connecting',
    failures: 0,
    pending: resume ? { type: 'sync', revision: -1 } : ticket.start,
  };
}
function restore(storage: Storage | null): Connection | null {
  const value = storage && readItem(storage, ROOM);
  if (!isObject(value) || !isKey(value.key) || !isObject(value.start))
    return null;
  if (
    typeof value.touched !== 'number' ||
    Date.now() - value.touched > 86_400_000
  )
    return null;
  const { type, invite } = value.start;
  let start: Start;
  if (type === 'find') start = { type };
  else if ((type === 'host' || type === 'join') && isKey(invite))
    start = { type, invite };
  else return null;
  return connecting({ key: value.key, start }, value.ready === true);
}
function restoreCursor(storage: Storage | null): Cursor | null {
  const saved = storage && readItem(storage, CURSOR);
  if (
    !isObject(saved) ||
    !isKey(saved.key) ||
    typeof saved.game !== 'number' ||
    typeof saved.revealed !== 'number' ||
    typeof saved.counted !== 'number' ||
    !Number.isSafeInteger(saved.revealed) ||
    saved.revealed < 0 ||
    !Number.isSafeInteger(saved.counted) ||
    saved.counted < 0
  )
    return null;
  return {
    key: saved.key,
    game: saved.game,
    revealed: saved.revealed,
    counted: saved.counted,
  };
}
function incomingLink() {
  const hash = window.location.hash;
  return hash.startsWith('#join=') ? hash.slice(6) : null;
}
function clearLink() {
  if (
    window.location.hash.startsWith('#join=') ||
    window.location.hash === '#online'
  )
    history.replaceState(
      null,
      '',
      window.location.pathname + window.location.search,
    );
}

async function send(
  key: string,
  command: Command,
  signal: AbortSignal,
): Promise<Reply> {
  const response = await fetch(api, {
    method: 'POST',
    cache: 'no-store',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...command, key }),
    signal,
  });
  if (!response.ok && response.status !== 400)
    throw new Error('Table unavailable');
  return (await response.json()) as Reply;
}

function receive(room: Connection, reply: Reply): Connection | null {
  const ready = { ...room, pending: null, failures: 0 };
  switch (reply.kind) {
    case 'left':
      return null;
    case 'unchanged':
      return {
        ...ready,
        match: room.match && { ...room.match, away: reply.away },
      };
    case 'playing':
      return { ...ready, phase: 'playing', match: reply };
    case 'closed':
      return { ...ready, phase: 'closed', match: reply.final ?? room.match };
    case 'invalid':
      // Refresh once if a stale tab sent a play for an earlier turn.
      if (room.match && room.pending?.type === 'move')
        return { ...ready, pending: { type: 'sync', revision: -1 } };
      return { ...ready, phase: reply.kind };
    default:
      return { ...ready, phase: reply.kind };
  }
}

function finished(room: Connection) {
  return (
    room.phase !== 'playing' &&
    room.phase !== 'connecting' &&
    room.phase !== 'waiting'
  );
}

function nextRequest(room: Connection): number {
  if (room.failures)
    return Math.min(12_000, 800 * 2 ** Math.min(room.failures - 1, 4));
  if (room.pending) return 0;
  if (document.hidden) return 8_000;
  if (room.match?.toAct && room.match.legal.length > 0) return 4_000;
  return room.match ? 1100 : 1700;
}

function useConnection(storage: Storage | null) {
  const [room, setRoom] = useState(() => restore(storage));
  const [incoming, setIncoming] = useState(() => incomingLink());
  useEffect(() => {
    const updated = () => {
      setIncoming(incomingLink());
    };
    const visible = () => {
      if (!document.hidden)
        setRoom((current) =>
          current &&
          (!current.pending || current.failures > 0) &&
          !finished(current)
            ? {
                ...current,
                failures: 0,
                pending: current.pending ?? {
                  type: 'sync',
                  revision: current.match?.revision ?? -1,
                },
              }
            : current,
        );
    };
    window.addEventListener('hashchange', updated);
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('online', visible);
    return () => {
      window.removeEventListener('hashchange', updated);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('online', visible);
    };
  }, []);

  const key = room?.ticket.key;
  const phase = room?.phase;
  const ticket = room?.ticket;
  const revision = room?.match?.revision;
  useEffect(() => {
    if (!storage) return;
    if (ticket) {
      writeItem(storage, ROOM, {
        ...ticket,
        ready: phase !== 'connecting',
        touched: Date.now(),
      });
    }
  }, [storage, ticket, phase, revision]);

  useEffect(() => {
    if (!room || finished(room)) return;
    const controller = new AbortController();
    let active = true;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const request = async () => {
      timeout = setTimeout(() => {
        controller.abort();
      }, 9000);
      const command = room.pending ?? {
        type: 'sync',
        revision: room.match?.revision ?? -1,
      };
      try {
        const reply = await send(room.ticket.key, command, controller.signal);
        if (!active) return;
        if (reply.kind === 'left' && storage) forget(storage, room.ticket.key);
        setRoom((current) =>
          current === room ? receive(room, reply) : current,
        );
      } catch {
        if (active)
          setRoom((current) =>
            current === room
              ? { ...room, failures: room.failures + 1 }
              : current,
          );
      }
    };
    const timer = setTimeout(() => {
      void request();
    }, nextRequest(room));
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
      clearTimeout(timeout);
    };
  }, [room, storage]);

  const dismissInvite = () => {
    setIncoming(null);
    clearLink();
  };
  const begin = (start: Start) => {
    dismissInvite();
    const saved = restore(storage);
    if (saved && !room) {
      setRoom(saved);
      return;
    }
    const ticket = { key: randomKey(), start };
    setRoom(connecting(ticket));
  };
  function issue(command: Command) {
    setRoom((current) =>
      current && (!current.pending || current.pending.type === 'sync')
        ? { ...current, pending: command, failures: 0 }
        : current,
    );
  }
  function leave() {
    if (!room) return;
    if (finished(room) || room.failures > 0) {
      if (storage) forget(storage, room.ticket.key);
      // Best effort when a player explicitly leaves during a network failure.
      if (!finished(room))
        void fetch(api, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'leave', key: room.ticket.key }),
          keepalive: true,
        }).catch(() => undefined);
      setRoom(null);
    } else issue({ type: 'leave' });
  }
  const invite =
    incoming !== null &&
    ticket?.start.type !== 'find' &&
    ticket?.start.invite === incoming
      ? null
      : incoming;
  return { room, begin, incoming: invite, dismissInvite, leave, issue, key };
}

function forget(storage: Storage, key: string) {
  const current = readItem(storage, ROOM);
  if (isObject(current) && current.key === key) {
    removeItem(storage, ROOM);
    removeItem(storage, CURSOR);
  }
}

export function useOnline(
  storage: Storage | null,
  pace: number,
  paused: boolean,
) {
  const { room, begin, incoming, dismissInvite, leave, issue, key } =
    useConnection(storage);
  const match = room?.match;
  const [cursor, setCursor] = useState(() => restoreCursor(storage));
  const valid =
    match &&
    cursor &&
    cursor.key === key &&
    cursor.game === match.game &&
    cursor.revealed <= match.events.length &&
    cursor.counted <= 32;
  const timeline: Timeline | null = match
    ? {
        human: match.human,
        startingScores: [0, 0],
        events: match.events,
        revealed: valid ? cursor.revealed : 0,
        counted: valid ? cursor.counted : 0,
      }
    : null;
  const pause = timeline ? nextPause(timeline) : null;
  const advance = () => {
    if (!timeline || !match || !key) return;
    const { revealed, counted } = reveal(timeline);
    withMotion(() => {
      setCursor({ key, game: match.game, revealed, counted });
    });
  };
  const delay = !paused && pause?.kind === 'after' ? pause.ms * pace : null;
  useEffect(() => {
    if (delay === null) return;
    const timer = setTimeout(advance, delay);
    return () => {
      clearTimeout(timer);
    };
  }, [
    delay,
    key,
    match?.game,
    timeline?.revealed,
    timeline?.counted,
    timeline?.events.length,
  ]);
  useEffect(() => {
    if (storage && cursor && cursor.key === key)
      writeItem(storage, CURSOR, cursor);
  }, [cursor, storage, key]);

  const busy = !!room?.pending && room.pending.type !== 'sync';
  const act = (action: Action) => {
    if (match)
      issue({ type: 'move', game: match.game, moves: match.moves, action });
  };
  const rematch = () => {
    if (match) issue({ type: 'rematch', game: match.game });
  };
  const problem = !!room && finished(room);
  const game =
    match && timeline && pause
      ? {
          session: timeline,
          pause,
          act,
          continueShow: advance,
          humanToAct: !busy && !problem && match.toAct && caughtUp(timeline),
          legal: match.legal,
          rematch: match.rematch,
          requestRematch: rematch,
          away: match.away,
          ended: problem,
          busy,
        }
      : null;
  return { room, begin, incoming, dismissInvite, leave, game, busy, problem };
}
export type Online = ReturnType<typeof useOnline>;
