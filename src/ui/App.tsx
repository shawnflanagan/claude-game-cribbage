import { onlineSite, pagesOrigin } from '../shared/online';
import { Lobby } from './components/Lobby';
import { useOnline } from './useOnline';
import { summarize } from './summary';
import { suggest } from './hint';
import { useEffect, useState, useRef } from 'react';
import { viewFor, otherSeat, type PerSeat } from '../engine';
import mark from './art/mark.svg';
import { Guide } from './components/Guide';
import { unlock, playSound } from './sound';
import { readItem, writeItem, isObject } from './storage';
import {
  UsersRound,
  BookOpen,
  History,
  Volume2,
  VolumeX,
  Settings,
  Plus,
  X,
} from 'lucide-react';
import { heuristicOpponent, randomOpponent } from '../opponent';
import { Board } from './components/Board';
import { Log } from './components/Log';
import { Table } from './components/Table';
import {
  EMPTY_RECORD,
  gameKey,
  loadRecord,
  recordGame,
  saveRecord,
} from './record';
import { present } from './session';
import { useGame } from './useGame';

type Props = {
  /** Seed of the first Game; a fresh one is drawn when omitted. */
  seed?: number;
  /** Scores the first Game starts from: a handicap, or a short Game in tests. */
  startingScores?: PerSeat<number>;
  /** Scales the presentation delays; 0 makes everything instant for tests. */
  pace?: number;
  confirmNewGame?: () => boolean;
  confirmResetRecord?: () => boolean;
  /** Where the Game in progress and the Record are kept; null keeps nothing. */
  storage?: Storage | null;
};

export function App({
  seed,
  startingScores,
  pace = 1,
  confirmNewGame,
  confirmResetRecord = () => window.confirm('Reset the record to nothing?'),
  storage = browserStorage(),
}: Props) {
  const [panel, setPanel] = useState<Panel | null>(() =>
    location.hash === '#online' ? 'Play online' : null,
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const [prefs, setPrefs] = useState(() => readPrefs(storage));
  useEffect(() => {
    if (storage) writeItem(storage, 'cribbage.preferences', prefs);
  }, [storage, prefs]);
  const online = useOnline(storage, pace * prefs.speed, panel !== null);
  const remote = online.game;
  const [minimized, setMinimized] = useState(false);
  const searching =
    online.room?.phase === 'waiting' &&
    online.room.ticket.start.type === 'find';
  const inBackground = minimized && searching;
  const connected = !!remote;
  useEffect(() => {
    if (connected) {
      setMinimized(false);
      setPanel(null);
    }
  }, [connected]);
  const required =
    online.room !== null &&
    !inBackground &&
    (!remote ||
      (online.problem &&
        !remote.session.events.some((e) => e.type === 'game-won')));
  const lobby = required || online.incoming !== null || panel === 'Play online';
  const visible = lobby ? 'Play online' : panel;
  const dismiss = () => {
    if (online.incoming !== null || panel === 'Play online')
      online.dismissInvite();
    setPanel(null);
  };
  const openOnline = () => {
    if (
      (import.meta.env.BASE_URL !== '/' && location.origin !== pagesOrigin) ||
      location.protocol === 'file:'
    ) {
      window.location.assign(onlineSite + '/#online');
      return;
    }
    if (searching) {
      setMinimized(false);
      setPanel(null);
      return;
    }
    setPanel('Play online');
  };
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (visible) {
      if (!el.open) el.showModal();
    } else if (el.open) el.close();
  }, [visible]);
  const [firstSeed] = useState(() => seed ?? freshSeed());
  const solo = useGame(
    firstSeed,
    prefs.casual ? randomOpponent : heuristicOpponent,
    pace * prefs.speed,
    storage,
    startingScores === undefined ? {} : { scores: startingScores },
    visible !== null || remote !== null,
  );
  const game = remote ?? solo;
  const { session } = game;
  const opponent = remote ? 'Opponent' : 'Computer';
  const toolLabel = remote
    ? 'Table options'
    : searching
      ? 'Match search'
      : 'Play online';
  const human = session.human;
  const model = present(session);
  const deal = () => {
    setPanel(null);
    solo.newGame(freshSeed());
  };
  const startNew = () => {
    if (remote) {
      online.leave();
      return;
    }
    if (model.stage === 'over') deal();
    else if (confirmNewGame === undefined) setPanel('New game');
    else if (confirmNewGame()) deal();
  };
  const previous = useRef(session.revealed);
  useEffect(() => {
    const moved = session.revealed > previous.current;
    previous.current = session.revealed;
    if (!prefs.sound || !moved) return;
    const event = session.events[session.revealed - 1];
    if (event?.type === 'scored') playSound('score');
    else if (event?.type === 'game-won') playSound('win');
    else if (
      event?.type === 'dealt' ||
      event?.type === 'card-played' ||
      event?.type === 'starter-cut' ||
      event?.type === 'discarded'
    )
      playSound('card');
  }, [session, prefs.sound]);
  // The Record grows when the win is revealed, never for an abandoned Game.
  const [record, setRecord] = useState(() =>
    storage === null ? EMPTY_RECORD : loadRecord(storage),
  );
  const result = remote ? null : model.result;
  const key =
    solo.session.gameId ??
    gameKey(solo.session.seed, solo.session.actions.length);
  useEffect(() => {
    if (result === null) return;
    const next = recordGame(record, result, human, key);
    if (next === record) return;
    if (storage !== null) saveRecord(storage, next);
    setRecord(next);
  }, [result, human, key, record, storage]);
  // A reset leaves the Game on screen uncounted too, so the slate is clean.
  const resetRecord = () => {
    if (!confirmResetRecord()) return;
    const cleared = { ...EMPTY_RECORD, lastGame: result === null ? null : key };
    if (storage !== null) saveRecord(storage, cleared);
    setRecord(cleared);
  };
  const player = (seat: 0 | 1) => (
    <div className={seat === human ? 'player blue' : 'player coral'}>
      <i />
      {seat === human ? 'You' : opponent}{' '}
      <strong key={model.scores[seat]}>{model.scores[seat]}</strong>
      {model.dealer === seat && <span className="dealer">Dealer</span>}
    </div>
  );
  const toggleSound = () => {
    if (!prefs.sound) {
      unlock();
      playSound('score');
    }
    setPrefs({ ...prefs, sound: !prefs.sound });
  };
  return (
    <div
      className={'app ' + (prefs.night ? 'night' : '')}
      onPointerDown={() => {
        if (prefs.sound) unlock();
      }}
      onKeyDown={() => {
        if (prefs.sound) unlock();
      }}
      onClick={(e) => {
        if (prefs.sound && (e.target as HTMLElement).closest('button.card'))
          playSound('card');
      }}
    >
      <header className="top">
        <div className="wrap">
          <h1>
            <img alt="" src={mark} />
            Cribbage
          </h1>
          <nav aria-label="Game tools">
            <button
              className="tool"
              aria-label="How to play"
              title="How to play"
              onClick={() => {
                setPanel('How to play');
              }}
            >
              <BookOpen />
              <span>How to play</span>
            </button>
            <button
              className="tool"
              aria-label="Game log"
              title="Game log and record"
              onClick={() => {
                setPanel('Game log');
              }}
            >
              <History />
              <span>Game log</span>
            </button>
            <span className="divider" />
            <button
              className="tool sound-tool"
              aria-label={prefs.sound ? 'Mute sound' : 'Enable sound'}
              title={prefs.sound ? 'Mute sound' : 'Enable sound'}
              onClick={toggleSound}
            >
              {prefs.sound ? <Volume2 /> : <VolumeX />}
            </button>
            <button
              className="tool"
              aria-label="Settings"
              title="Settings"
              onClick={() => {
                setPanel('Settings');
              }}
            >
              <Settings />
            </button>
            <button
              className="online-tool"
              aria-label={toolLabel}
              title={toolLabel}
              onClick={openOnline}
            >
              <UsersRound />
              <span>
                {remote ? 'Table' : searching ? 'In queue' : 'Online'}
              </span>
            </button>
            {!remote && (
              <button className="new" aria-label="New game" onClick={startNew}>
                <Plus />
                <span>New game</span>
              </button>
            )}
          </nav>
        </div>
      </header>
      <div className="wrap arena">
        <div className="scores" aria-label="Scores">
          {player(human)}
          {remote && !remote.ended && (online.room?.failures || remote.away) ? (
            <button
              className="connection"
              title="Table options"
              onClick={openOnline}
            >
              <span role="status">
                {online.room?.failures ? 'Reconnecting…' : 'Opponent away'}
              </span>
            </button>
          ) : (
            <div className="round">
              Round {model.round || 1} <i />
              <span>First to 121</span>
            </div>
          )}
          {player(otherSeat(human))}
        </div>
        <Board
          opponent={opponent}
          scores={model.scores}
          previous={model.previousScores}
          human={human}
        />
        <Table
          key={remote ? 'online' : 'computer'}
          online={remote}
          {...(remote
            ? {}
            : { onHint: () => suggest(viewFor(solo.session.engine, human)) })}
          model={model}
          human={human}
          legal={game.legal}
          humanToAct={game.humanToAct}
          pause={game.pause}
          onAct={game.act}
          onContinue={game.continueShow}
          onNewGame={startNew}
          record={result ? recordGame(record, result, human, key) : record}
          summary={
            model.result
              ? summarize(session.events, session.startingScores)
              : null
          }
          onResetRecord={resetRecord}
        />
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="panel-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!required || online.incoming !== null) dismiss();
        }}
        onClick={(e) => {
          if (
            e.target === e.currentTarget &&
            (!required || online.incoming !== null)
          )
            dismiss();
        }}
      >
        <div className="sheet">
          <header>
            <h2 id="panel-title">
              {lobby
                ? online.incoming !== null
                  ? 'Private invitation'
                  : remote
                    ? 'Online table'
                    : online.room?.ticket.start.type === 'host'
                      ? 'Invite a friend'
                      : 'Play online'
                : panel}
            </h2>
            {(!required || online.incoming !== null) && (
              <button aria-label="Close" className="tool" onClick={dismiss}>
                <X />
              </button>
            )}
          </header>
          {lobby && (
            <Lobby
              online={online}
              close={dismiss}
              minimize={() => {
                setPanel(null);
                setMinimized(true);
              }}
              begin={(start) => {
                setPanel(null);
                setMinimized(false);
                online.begin(start);
              }}
              leave={() => {
                setPanel(null);
                online.leave();
              }}
            />
          )}
          {visible === 'How to play' && <Guide />}
          {visible === 'New game' && (
            <>
              <p>
                This will replace your current game. Your win and loss record
                will stay the same.
              </p>
              <div className="controls">
                <button
                  className="quiet"
                  onClick={() => {
                    setPanel(null);
                  }}
                >
                  Keep playing
                </button>
                <button className="action" onClick={deal}>
                  Deal new game
                </button>
              </div>
              <button className="switch" onClick={openOnline}>
                <UsersRound /> Play online{' '}
                <span>Find a match or invite a friend</span>
              </button>
            </>
          )}
          {visible === 'Settings' && (
            <>
              {!remote && (
                <>
                  <h3>Computer opponent</h3>
                  <div className="options">
                    {['Casual', 'Standard'].map((label, i) => (
                      <button
                        key={label}
                        aria-pressed={prefs.casual === (i === 0)}
                        onClick={() => {
                          setPrefs({ ...prefs, casual: i === 0 });
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <p>
                    {prefs.casual
                      ? 'Plays random legal moves for a relaxed game.'
                      : 'Weighs discards and looks for scoring plays.'}{' '}
                    Changes apply from the next computer decision.
                  </p>
                </>
              )}
              <h3>Game speed</h3>
              <div className="options">
                {(
                  [
                    ['Slow', 1.6],
                    ['Normal', 1],
                    ['Fast', 0.35],
                  ] as const
                ).map(([label, speed]) => (
                  <button
                    key={label}
                    aria-pressed={prefs.speed === speed}
                    onClick={() => {
                      setPrefs({ ...prefs, speed });
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <h3>Table felt</h3>
              <div className="options">
                {['Evergreen', 'Midnight'].map((label, i) => (
                  <button
                    key={label}
                    aria-pressed={prefs.night === (i === 1)}
                    onClick={() => {
                      setPrefs({ ...prefs, night: i === 1 });
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button className="switch" onClick={toggleSound}>
                Sound effects <b>{prefs.sound ? 'On' : 'Off'}</b>
              </button>
            </>
          )}
          <div hidden={visible !== 'Game log'}>
            {!remote && (
              <div className="stats">
                <span>
                  Wins <b>{record.you.wins}</b>
                </span>
                <span>
                  Losses <b>{record.computer.wins}</b>
                </span>
                <span>
                  Skunks won{' '}
                  <b>{record.you.skunks + record.you.doubleSkunks}</b>
                </span>
              </div>
            )}
            <Log
              opponent={opponent}
              events={session.events.slice(0, session.revealed)}
              human={human}
            />
          </div>
        </div>
      </dialog>
    </div>
  );
}
type Panel =
  'Play online' | 'How to play' | 'New game' | 'Settings' | 'Game log';
function readPrefs(storage: Storage | null) {
  const value = storage && readItem(storage, 'cribbage.preferences');
  const p = isObject(value) ? value : {};
  return {
    night: p.night === true,
    sound: p.sound !== false,
    speed: p.speed === 0.35 || p.speed === 1.6 ? p.speed : 1,
    casual: p.casual === true,
  };
}
function freshSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
