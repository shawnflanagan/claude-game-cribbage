import { useState } from 'react';
import { DISCARD_SIZE, sameCard, type Card } from '../../engine';
import { cardKey } from '../cards';
import { CardBack, CardView } from './CardView';

type DiscardProps = {
  cards: readonly Card[];
  enabled: boolean;
  help?: React.ReactNode;
  suggested?: readonly Card[];
  onDiscard: (cards: readonly [Card, Card]) => void;
};

/** Six cards; tap two, then send them to the Crib. */
export function DiscardHand({
  cards,
  enabled,
  help,
  suggested = [],
  onDiscard,
}: DiscardProps) {
  const [selected, setSelected] = useState<readonly Card[]>([]);
  const toggle = (card: Card) => {
    setSelected((current) =>
      current.some((c) => sameCard(c, card))
        ? current.filter((c) => !sameCard(c, card))
        : current.length < DISCARD_SIZE
          ? [...current, card]
          : current,
    );
  };
  const [a, b] = selected;
  const ready = enabled && a !== undefined && b !== undefined;
  return (
    <div className="hand">
      <div className="cards">
        {cards.map((card) => (
          <CardView
            key={cardKey(card)}
            card={card}
            lit={suggested.some((c) => sameCard(c, card))}
            selected={selected.some((c) => sameCard(c, card))}
            disabled={!enabled}
            onClick={() => {
              toggle(card);
            }}
          />
        ))}
      </div>
      <div className="controls">
        <button
          aria-label="Send to crib"
          type="button"
          className="action"
          disabled={!ready}
          onClick={() => {
            if (a !== undefined && b !== undefined) {
              onDiscard([a, b]);
              setSelected([]);
            }
          }}
        >
          Send to crib{' '}
          <span className="counter" aria-live="polite">
            {selected.length} / 2
          </span>
        </button>
        {help}
      </div>
    </div>
  );
}

type PeggingProps = {
  cards: readonly Card[];
  /** Which cards may be played right now; empty when it is not your turn. */
  legal: readonly Card[];
  suggested?: readonly Card[];
  onPlay: (card: Card) => void;
};

/** Your remaining cards; one tap plays, illegal cards are greyed out. */
export function PeggingHand({
  cards,
  legal,
  suggested = [],
  onPlay,
}: PeggingProps) {
  return (
    <div className="hand">
      <div className="cards">
        {cards.map((card) => (
          <CardView
            key={cardKey(card)}
            card={card}
            lit={suggested.some((c) => sameCard(c, card))}
            disabled={!legal.some((c) => sameCard(c, card))}
            onClick={() => {
              onPlay(card);
            }}
          />
        ))}
      </div>
    </div>
  );
}

type ShownProps = {
  cards: readonly Card[];
  /** Cards to lift with a glow while their Combination is counted. */
  lit?: readonly Card[];
};

export function ShownHand({ cards, lit = [] }: ShownProps) {
  return (
    <div className="hand">
      <div className="cards">
        {cards.map((card) => (
          <CardView
            key={cardKey(card)}
            card={card}
            lit={lit.some((c) => sameCard(c, card))}
          />
        ))}
      </div>
    </div>
  );
}

export function HiddenHand({ size }: { size: number }) {
  return (
    <div className="hand">
      <div className="cards">
        {Array.from({ length: size }, (_, i) => (
          <CardBack key={i} slot={`hidden-${String(i)}`} />
        ))}
      </div>
    </div>
  );
}
