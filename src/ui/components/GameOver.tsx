import type { Online } from '../useOnline';
import { Trophy, Flag } from 'lucide-react';
import type { Summary } from '../summary';
import { otherSeat, type GameResult, type Seat } from '../../engine';
import { describeSkunk } from '../log';
import { describeRecord, type GameRecord } from '../record';

type Props = {
  online?: Online['game'];
  result: GameResult;
  human: Seat;
  record: GameRecord;
  summary?: Summary | null;
  onNewGame: () => void;
  onResetRecord: () => void;
};

export function GameOver({
  result,
  online = null,
  human,
  record,
  summary = null,
  onNewGame,
  onResetRecord,
}: Props) {
  const opponent = online ? 'Opponent' : 'Computer';
  const won = result.winner === human;
  const skunk = describeSkunk(result);
  const shown = describeRecord(record);
  return (
    <section className="game-over" aria-labelledby="result-title">
      <div className="eyebrow">{won ? <Trophy /> : <Flag />} Game complete</div>
      <h2 id="result-title">{won ? 'You win!' : opponent + ' wins.'}</h2>
      <p>
        You {result.scores[human]}, {opponent} {result.scores[otherSeat(human)]}
        .
      </p>
      {skunk !== null && <p className="skunk">{skunk}</p>}
      {summary && (
        <table className="final-scores" aria-label="Points by source">
          <thead>
            <tr>
              <th>Points</th>
              <th>You</th>
              <th>{opponent}</th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(summary) as (keyof Summary)[]).map((source) => (
              <tr key={source}>
                <th>{source}</th>
                <td>{summary[source][human]}</td>
                <td>{summary[source][otherSeat(human)]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {online ? (
        <>
          <p role="status">
            {online.ended
              ? 'Your opponent has left.'
              : online.rematch === 'received'
                ? 'Your opponent wants a rematch.'
                : online.rematch === 'sent'
                  ? 'Waiting for your opponent…'
                  : 'Play another game with this opponent?'}
          </p>
          {!online.ended && (
            <button
              className="action"
              disabled={online.busy || online.rematch === 'sent'}
              onClick={online.requestRematch}
            >
              {online.rematch === 'received'
                ? 'Accept rematch'
                : online.rematch === 'sent'
                  ? 'Rematch requested'
                  : 'Request rematch'}
            </button>
          )}
          <button className="quiet" onClick={onNewGame}>
            Leave table
          </button>
        </>
      ) : (
        <>
          <div className="record" aria-label="Record">
            <p className="record-lead">{shown.lead}</p>
            {shown.skunks !== null && (
              <p className="record-skunks">{shown.skunks}</p>
            )}
          </div>
          <button
            type="button"
            className="action"
            onClick={onNewGame}
            autoFocus
          >
            New game
          </button>
          <button
            type="button"
            className="quiet quiet-dark"
            onClick={onResetRecord}
          >
            Reset record
          </button>
        </>
      )}
    </section>
  );
}
