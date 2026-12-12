import type { Online } from '../useOnline';
import type { Summary } from '../summary';
import { useState } from 'react';
import { Lightbulb } from 'lucide-react';
import type { Hint } from '../hint';
import {
  otherSeat,
  sameCard,
  type Action,
  type Card,
  type Seat,
  type Tally,
} from '../../engine';
import { cardKey, formatCard } from '../cards';
import { combinations, describeCut, seatName } from '../log';
import type { GameRecord } from '../record';
import type { LastTally, Pause, TableModel } from '../session';
import { combinationName, chipLabel, countingOrder, showPhrase } from '../show';
import { cardName, CardBack, CardView } from './CardView';
import { GameOver } from './GameOver';
import { DiscardHand, HiddenHand, PeggingHand, ShownHand } from './Hand';

type Props = {
  online?: Online['game'];
  onHint?: () => Hint;
  model: TableModel;
  human: Seat;
  /** The human's legal Pegging cards right now; empty unless it is their turn. */
  legal: readonly Card[];
  humanToAct: boolean;
  pause: Pause;
  onAct: (action: Action) => void;
  onContinue: () => void;
  onNewGame: () => void;
  record: GameRecord;
  summary?: Summary | null;
  onResetRecord: () => void;
};

export function Table({
  onHint,
  online = null,
  model,
  human,
  legal,
  humanToAct,
  pause,
  onAct,
  onContinue,
  onNewGame,
  record,
  summary = null,
  onResetRecord,
}: Props) {
  const computer = otherSeat(human);
  const opponent = online ? 'Opponent' : 'Computer';
  const who = (seat: Seat) =>
    seat === computer ? opponent : seatName(seat, human);
  const otherDiscards =
    model.hidden?.discardSize ?? model.discards[computer].length;
  const showing = model.stage === 'show';
  const latestShow = model.shows.at(-1);
  const [review, setReview] = useState<{
    show: typeof latestShow;
    index: number;
  } | null>(null);
  const index =
    review && review.show === latestShow ? review.index : model.counted;
  const lit = latestShow === undefined ? [] : litCards(latestShow.tally, index);
  const active = latestShow?.seat;
  const isCrib = latestShow?.source === 'crib';
  const done = pause.kind === 'continue';
  const status = statusLine(model, human, humanToAct, who).replaceAll(
    'Computer',
    opponent,
  );
  const sorted = (cards: readonly Card[]) =>
    [...cards].sort((a, b) => a.rank - b.rank);
  const [advice, setAdvice] = useState<{ hand: string; hint: Hint } | null>(
    null,
  );
  const hand = model.hands[human];
  const handId = String(model.round) + hand.map(cardKey).join();
  const hint = humanToAct && advice?.hand === handId ? advice.hint : undefined;
  const help = onHint && (
    <button
      className="quiet hint"
      disabled={!humanToAct}
      aria-pressed={!!hint}
      onClick={() => {
        setAdvice(hint ? null : { hand: handId, hint: onHint() });
      }}
    >
      <Lightbulb />
      Hint
    </button>
  );
  const cribName =
    model.dealer === human
      ? 'your crib'
      : online
        ? 'their crib'
        : 'the computer’s crib';
  const peg = model.stage === 'pegging';
  const cutting = model.stage === 'cutting';
  const tally = model.lastTally;
  return (
    <main className={'table ' + model.stage}>
      <div className="sr" role="status">
        {status}
      </div>
      {model.stage === 'over' && model.result ? (
        <GameOver
          online={online}
          result={model.result}
          human={human}
          record={record}
          summary={summary}
          onNewGame={onNewGame}
          onResetRecord={onResetRecord}
        />
      ) : cutting ? (
        <div className="cut">
          <div className="eyebrow">
            {online ? 'Match found · ' : ''}Cut for deal
          </div>
          <div className="cards">
            {model.cuts ? (
              <>
                <div>
                  <CardView card={model.cuts[human]} />
                  You
                </div>
                <div>
                  <CardView card={model.cuts[computer]} />
                  {opponent}
                </div>
              </>
            ) : (
              <CardBack slot="cut" />
            )}
          </div>
          <h2>
            {model.cuts === null
              ? 'Low card deals'
              : model.dealer === human
                ? 'You deal first'
                : model.dealer === null
                  ? 'Tie · Cut again'
                  : opponent + ' deals first'}
          </h2>
        </div>
      ) : showing ? (
        <div className="counting">
          <div className="eyebrow">
            The show · {model.shows.length || 1} of 3
          </div>
          <h2>
            {latestShow
              ? (active === human ? 'Your' : opponent + '’s') +
                (isCrib ? ' crib' : ' hand')
              : 'Counting hands'}
            {latestShow && (
              <b>
                {' '}
                +
                {countingOrder(latestShow.tally)
                  .slice(0, model.counted)
                  .reduce((s, c) => s + c.points, 0)}
              </b>
            )}
          </h2>
          <div className="show-cards">
            <div className="starter">
              {model.starter && (
                <CardView
                  card={model.starter}
                  lit={lit.some(
                    (c) => model.starter && sameCard(c, model.starter),
                  )}
                />
              )}
              <span>Starter</span>
            </div>
            <section
              aria-label={opponent}
              className={active === computer && !isCrib ? '' : 'sr'}
            >
              {model.shows.some(
                (s) => s.seat === computer && s.source === 'hand',
              ) ? (
                <ShownHand cards={sorted(model.kept[computer])} lit={lit} />
              ) : (
                <HiddenHand
                  size={model.hidden ? 4 : model.kept[computer].length}
                />
              )}
            </section>
            <section
              aria-label="You"
              className={active === human && !isCrib ? '' : 'sr'}
            >
              <ShownHand cards={sorted(model.kept[human])} lit={lit} />
            </section>
            {model.crib && <ShownHand cards={sorted(model.crib)} lit={lit} />}
          </div>
          {latestShow && (
            <>
              <p className="phrase sr" aria-live="polite">
                {showPhrase(latestShow.tally, model.counted)}
              </p>
              <div className="breakdown">
                {latestShow.tally.total === 0
                  ? 'No points this time'
                  : countingOrder(latestShow.tally)
                      .slice(0, model.counted)
                      .map((c, i) => (
                        <button
                          key={i}
                          title={c.cards.map(formatCard).join(' ')}
                          aria-label={
                            combinationName(c) +
                            ' for ' +
                            String(c.points) +
                            ' with ' +
                            c.cards.map(cardName).join(', ')
                          }
                          disabled={!done}
                          aria-pressed={index === i + 1}
                          onClick={() => {
                            setReview({ show: latestShow, index: i + 1 });
                          }}
                        >
                          {combinationName(c)} <b>+{c.points}</b>
                        </button>
                      ))}
              </div>
            </>
          )}
          {done ? (
            <button className="action" onClick={onContinue}>
              Continue
            </button>
          ) : (
            <span className="waiting">Counting…</span>
          )}
        </div>
      ) : (
        <>
          <section className="seat seat-computer" aria-label={opponent}>
            <HiddenHand
              size={model.hidden?.handSize ?? model.hands[computer].length}
            />
            <span className="opponent">
              {model.saidGo === computer ? opponent + ' says “Go”' : opponent}
            </span>
          </section>
          <section className="middle">
            <div className="deck-area">
              {model.starter ? (
                <CardView card={model.starter} />
              ) : (
                <CardBack slot="deck" />
              )}
              <span className="label">
                {model.starter ? 'Starter' : 'Deck'}
              </span>
            </div>
            <div className="focus">
              {peg ? (
                <PlayRows model={model} human={human} opponent={opponent} />
              ) : (
                <>
                  <div className="eyebrow">
                    {humanToAct ? 'Your turn' : 'Discard'}
                  </div>
                  <h2>
                    {hand.length === 6 ? (
                      <>
                        Choose <em>2 cards</em> for {cribName}
                      </>
                    ) : online && !otherDiscards ? (
                      'Waiting for opponent…'
                    ) : (
                      'Cutting the starter…'
                    )}
                  </h2>
                  {hint && (
                    <p className="tip" aria-live="polite">
                      {hint.message}
                    </p>
                  )}
                </>
              )}
            </div>
            <div className="crib-area">
              <div className="pile">
                {model.discards[human].map((c) => (
                  <CardBack key={cardKey(c)} of={c} />
                ))}
                {Array.from({ length: otherDiscards }, (_, i) => (
                  <CardBack key={i} slot={'crib-' + String(i)} />
                ))}
              </div>
              <span className="label">
                {model.dealer === human ? 'Your crib' : 'Their crib'}
              </span>
            </div>
          </section>
          <section className="seat seat-human" aria-label="You">
            {peg ? (
              <>
                <div className="prompt" aria-live="polite">
                  {hint
                    ? hint.message
                    : tally?.source === 'heels'
                      ? who(tally.seat) + ' · ' + combinations(tally.tally)
                      : model.saidGo === human
                        ? 'You say “Go”'
                        : humanToAct
                          ? model.saidGo === computer
                            ? opponent + ' says “Go” · Play again'
                            : 'Your turn · Play a card'
                          : hand.length === 0
                            ? 'Your cards are played'
                            : opponent + '’s turn'}
                </div>
                <PeggingHand
                  cards={sorted(hand)}
                  legal={humanToAct ? legal : []}
                  suggested={hint?.cards ?? []}
                  onPlay={(card) => {
                    onAct({ type: 'play', seat: human, card });
                  }}
                />
                <div className="controls">{help}</div>
              </>
            ) : hand.length === 6 ? (
              <DiscardHand
                cards={sorted(hand)}
                enabled={humanToAct}
                help={help}
                suggested={hint?.cards ?? []}
                onDiscard={(cards) => {
                  onAct({ type: 'discard', seat: human, cards });
                }}
              />
            ) : (
              <ShownHand cards={sorted(hand)} />
            )}
          </section>
        </>
      )}
    </main>
  );
}
function statusLine(
  model: TableModel,
  human: Seat,
  humanToAct: boolean,
  who: (seat: Seat) => string,
): string {
  switch (model.stage) {
    case 'cutting':
      return model.cuts === null
        ? 'Cutting for the deal.'
        : describeCut(model.cuts, model.dealer, human);
    case 'discarding':
      if (
        model.discards.every((d) => d.length > 0) ||
        (model.hidden?.discardSize && model.discards[human].length)
      )
        return 'Cutting the Starter.';
      if (model.discards[human].length > 0)
        return 'Waiting for the Computer to discard.';
      return humanToAct ? 'Choose your Discard for the Crib.' : 'Dealing.';
    case 'pegging':
      return humanToAct ? 'Your play.' : 'Computer is thinking.';
    case 'show': {
      const last = model.shows.at(-1);
      if (last === undefined) return 'The Show.';
      const what = last.source === 'crib' ? 'the Crib' : 'the Hand';
      const counts = `${who(last.seat)} ${last.seat === human ? 'count' : 'counts'} ${what}`;
      return model.counted < last.tally.combinations.length
        ? `${counts}.`
        : `${counts} for ${String(last.tally.total)}.`;
    }
    case 'over':
      return 'Game over.';
  }
}

/**
 * Group by player for assistive technology. Visually, the two groups
 * share a single timeline, with prior sequences stacked beside it.
 */
function PlayRows({
  model,
  human,
  opponent,
}: {
  model: TableModel;
  human: Seat;
  opponent: string;
}) {
  const computer = otherSeat(human);
  const columns = Math.max(model.sequence.length, 1);
  return (
    <div
      className="play-rows"
      data-size={model.sequence.length}
      data-piles={model.playedPile.some((p) => p.length > 0)}
      role="group"
      aria-label="Pegging"
      style={{
        gridTemplateColumns: `var(--pile-width) repeat(${String(columns)}, minmax(0,var(--card-w)))`,
      }}
    >
      <PlayRow
        opponent={opponent}
        seat={computer}
        human={human}
        model={model}
      />
      <div className="count" style={{ gridRow: 1, gridColumn: '1 / -1' }}>
        Count <strong>{model.count}</strong>
      </div>
      <PlayRow opponent={opponent} seat={human} human={human} model={model} />
    </div>
  );
}

type PlayRowProps = {
  opponent: string;
  seat: Seat;
  human: Seat;
  model: TableModel;
};

function PlayRow({ seat, human, model, opponent }: PlayRowProps) {
  const mine = seat === human;
  const pile = model.playedPile[seat];
  return (
    <div
      className={`play-row play-row-${mine ? 'human' : 'computer'}`}
      role="group"
      aria-label={mine ? 'Your played cards' : opponent + "'s played cards"}
    >
      <span
        className="played-pile"
        role="img"
        aria-label={`${String(pile.length)} played earlier`}
        style={{ gridRow: 2, gridColumn: 1 }}
      >
        {pile.map((card) => (
          <CardBack key={cardKey(card)} of={card} />
        ))}
        {pile.length > 0 && (
          <span className="pile-count" aria-hidden="true">
            {pile.length}
          </span>
        )}
      </span>
      {model.sequence.map((played, i) =>
        played.seat === seat ? (
          <span
            key={cardKey(played.card)}
            className="play-slot"
            style={{ gridRow: 2, gridColumn: i + 2, zIndex: i + 1 }}
          >
            <CardView card={played.card} />
            {i === model.sequence.length - 1 && (
              <Chips tally={model.lastTally} />
            )}
          </span>
        ) : null,
      )}
    </div>
  );
}

/** Why the pegs just moved: one chip per Combination of the latest play. */
function Chips({ tally }: { tally: LastTally | null }) {
  if (tally?.source !== 'pegging') return null;
  return (
    <span className="chips">
      {tally.tally.combinations.map((c, i) => (
        <span key={i} className="chip">
          {chipLabel(c)}
        </span>
      ))}
    </span>
  );
}

/** The cards of the Combination being counted out right now. */
function litCards(tally: Tally, counted: number): readonly Card[] {
  return countingOrder(tally)[counted - 1]?.cards ?? [];
}
