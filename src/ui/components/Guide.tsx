export function Guide() {
  return (
    <div className="guide">
      <p>
        Move your blue peg to <b>121</b> before your opponent gets there. Your
        second peg marks your previous score. The low cut deals first, then the
        deal alternates.
      </p>
      <h3>1. Build your hand</h3>
      <p>
        Pick two of your six cards and send them to the crib. The dealer gets to
        score this extra hand, so keep pairs and fives out of the other player’s
        crib when you can.
      </p>
      <p>
        Both players share a fifth card, the starter. If it’s a jack, the dealer
        scores two immediately for “heels.”
      </p>
      <h3>2. Play to 31</h3>
      <p>
        The non-dealer leads. Play one card at a time without taking the count
        over 31. Aces count as 1 and face cards as 10. Make 15 or 31 for two
        points. Consecutive matching ranks and runs ending with your card score
        too.
      </p>
      <p>
        If you can’t play, the game says “Go” for you. The other player keeps
        playing until neither can go. The last card earns one unless it made 31.
        The count resets and the other player leads if they can.
      </p>
      <h3>3. Count your cards</h3>
      <p>
        The non-dealer scores first, then the dealer, then the crib. Watch the
        highlights or select a scoring combination to see the cards again.
      </p>
      <dl>
        <dt>Each set totaling 15</dt>
        <dd>2</dd>
        <dt>Pair / three / four of a kind</dt>
        <dd>2 / 6 / 12</dd>
        <dt>Run of 3 or more ranks</dt>
        <dd>1 per card</dd>
        <dt>Flush of 4 or 5</dt>
        <dd>4 or 5</dd>
        <dt>Jack matching the starter’s suit</dt>
        <dd>1</dd>
      </dl>
      <p>
        Aces are low. Count each distinct longest run. For example, 3, 4, 4, 5
        makes two runs of three and a pair. A flush needs all four kept cards to
        match. In the crib the starter must match too.
      </p>
      <h3>Playing online</h3>
      <p>
        Choose Play online to find an anonymous opponent or invite a friend.
        Each player sees only their own hand. You can count the show at your own
        pace. Both players must finish their discards before the next starter
        appears.
      </p>
      <h3>Winning the game</h3>
      <p>
        The first player to reach 121 wins immediately. A losing score of 61–90
        is a skunk. At 60 or less it’s a double skunk.
      </p>
    </div>
  );
}
