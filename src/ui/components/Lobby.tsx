import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Globe2,
  Link2,
  LoaderCircle,
  Share2,
  UserRoundCheck,
  UsersRound,
} from 'lucide-react';
import {
  isKey,
  onlineSite,
  pagesOrigin,
  randomKey,
  type Start,
} from '../../shared/online';
import type { Online } from '../useOnline';

type Props = {
  online: Online;
  close: () => void;
  begin: (start: Start) => void;
  leave: () => void;
  minimize: () => void;
};

export function Lobby({ online, close, begin, leave, minimize }: Props) {
  const { room, incoming, busy, problem } = online;
  const find = () => {
    begin({ type: 'find' });
  };
  const host = () => {
    begin({ type: 'host', invite: randomKey() });
  };
  if (incoming !== null) {
    if (!isKey(incoming))
      return (
        <>
          <p>
            This invitation looks incomplete. Ask your friend for a fresh link.
          </p>
          <button className="action full" onClick={close}>
            Close
          </button>
        </>
      );
    if (room)
      return (
        <>
          <p>
            You already have an online table. Leave it before joining this
            invitation.
          </p>
          <div className="controls">
            <button className="quiet" onClick={close}>
              Stay here
            </button>
            <button
              className="action"
              disabled={busy && !room.failures}
              onClick={leave}
            >
              Leave current table
            </button>
          </div>
        </>
      );
    return (
      <div className="lobby">
        <div className="lobby-mark">
          <UsersRound />
        </div>
        <h3>You have a seat</h3>
        <p>
          Join a private game of cribbage. The first player to reach 121 wins.
        </p>
        <button
          className="action full"
          onClick={() => {
            begin({ type: 'join', invite: incoming });
          }}
        >
          Join game
        </button>
        <button className="quiet" onClick={close}>
          Maybe later
        </button>
      </div>
    );
  }
  if (!room)
    return (
      <>
        <button
          aria-label="Find a match"
          aria-describedby="public-info"
          className="match-choice public-match"
          onClick={find}
        >
          <Globe2 />
          <span>
            <strong>Find a match</strong>
            <small id="public-info">
              Play someone else looking for a game.
            </small>
          </span>
        </button>
        <button
          aria-label="Invite a friend"
          aria-describedby="private-info"
          className="match-choice"
          onClick={host}
        >
          <Link2 />
          <span>
            <strong>Invite a friend</strong>
            <small id="private-info">Share a private link for two.</small>
          </span>
        </button>
        <p className="lobby-note">
          Play anonymously, no account needed. Your computer game stays saved.
        </p>
      </>
    );
  const { start } = room.ticket;
  const isPublic = start.type === 'find';
  if (problem)
    return (
      <div className="lobby">
        <div className="lobby-mark">
          <UsersRound />
        </div>
        <h3>
          {room.phase === 'unavailable'
            ? 'This seat is taken or the link expired'
            : room.phase === 'closed'
              ? 'Your opponent left'
              : room.phase === 'expired'
                ? 'This table expired'
                : 'This table is unavailable'}
        </h3>
        <p>
          {room.phase === 'unavailable'
            ? 'Ask your friend for a new invitation, or find another player.'
            : 'You can start a new match or return to your computer game.'}
        </p>
        <button className="action full" onClick={find}>
          Find a match
        </button>
        <button className="quiet" onClick={leave}>
          Back to computer game
        </button>
      </div>
    );
  if (room.phase === 'playing')
    return (
      <>
        <p>
          {room.failures
            ? 'Connection interrupted. Trying to rejoin…'
            : room.match?.away
              ? 'Your opponent may have disconnected. They can still rejoin.'
              : isPublic
                ? 'You’re playing an anonymous public match.'
                : 'You’re playing a private match.'}
        </p>
        <p>
          Reload in this browser to return. Leaving ends the table for both
          players. Inactive games expire after 24 hours.
        </p>
        <div className="controls">
          <button className="quiet" onClick={close}>
            Keep playing
          </button>
          <button
            className="action"
            disabled={busy && !room.failures}
            onClick={leave}
          >
            Leave table
          </button>
        </div>
      </>
    );
  return (
    <div className="lobby">
      <div className="lobby-mark">
        {isPublic ? <Globe2 /> : <UserRoundCheck />}
      </div>
      <h3 role="status">
        <LoaderCircle className="spinner" />
        {room.failures
          ? 'Reconnecting…'
          : room.phase === 'connecting'
            ? 'Connecting…'
            : isPublic
              ? 'Looking for a player…'
              : 'Waiting for your friend…'}
      </h3>
      <p>
        {room.failures
          ? 'Check your connection. We’ll keep trying.'
          : isPublic
            ? 'Keep this tab open. The game starts as soon as another player joins the queue.'
            : start.type === 'host'
              ? 'Send this link to one friend. The game starts when they take the other seat.'
              : 'Getting your seat ready.'}
      </p>
      {room.phase === 'waiting' && isPublic && !room.failures && (
        <button className="action full" onClick={minimize}>
          Play computer while waiting
        </button>
      )}
      {room.phase === 'waiting' && start.type === 'host' && (
        <Invite code={start.invite} />
      )}
      <button
        className="quiet"
        onClick={leave}
        disabled={busy && !room.failures}
      >
        {isPublic ? 'Cancel search' : 'Cancel'}
      </button>
    </div>
  );
}

function Invite({ code }: { code: string }) {
  const origin =
    location.origin === pagesOrigin ||
    location.hostname.endsWith('.chatgpt.site')
      ? onlineSite
      : location.origin;
  const url = origin + '/#join=' + code;
  const field = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<'ready' | 'copied' | 'manual'>('ready');
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus('copied');
    } catch {
      field.current?.focus();
      field.current?.select();
      setStatus('manual');
    }
  }
  return (
    <div className="invitation">
      <input
        ref={field}
        readOnly
        aria-label="Private invite link"
        value={url}
        onFocus={(e) => {
          e.target.select();
        }}
      />
      <div className="controls">
        <button
          className="action"
          onClick={() => {
            void copy();
          }}
        >
          {status === 'copied' ? (
            <>
              <Check />
              Link copied
            </>
          ) : (
            <>
              <Copy />
              Copy link
            </>
          )}
        </button>
        {typeof navigator.share === 'function' && (
          <button
            className="quiet"
            onClick={() => {
              void navigator
                .share({
                  title: 'Cribbage',
                  text: 'Join me for a game of cribbage',
                  url,
                })
                .catch(() => undefined);
            }}
          >
            <Share2 />
            Share
          </button>
        )}
      </div>
      {status === 'manual' && (
        <p role="status">Copy the selected link to share it.</p>
      )}
    </div>
  );
}
