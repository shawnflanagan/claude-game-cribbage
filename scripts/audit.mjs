// Independent cross-check: enumerate all C(52,4) keeps x 48 starters.
// Count fifteens by dynamic programming and runs by rank multiplicity.
import { build } from 'vite';
const [bundle] = await build({
  configFile: false,
  logLevel: 'silent',
  build: {
    write: false,
    minify: false,
    lib: { entry: 'src/engine/index.ts', formats: ['es'] },
  },
});
const { scoreShow, fullDeck, tallyForPlay } = await import(
  'data:text/javascript;base64,' +
    Buffer.from(bundle.output[0].code).toString('base64')
);
const deck = fullDeck();
const freq = new Uint8Array(14),
  sums = new Uint8Array(16);
function independent(cards, starter) {
  freq.fill(0);
  sums.fill(0);
  sums[0] = 1;
  let score = 0;
  for (const { rank, suit } of [...cards, starter]) {
    const value = Math.min(rank, 10);
    for (let j = 15; j >= value; j--) sums[j] += sums[j - value];
    score += 2 * freq[rank]++;
    if (rank === 11 && suit === starter.suit && starter.rank !== 11) score++;
  }
  score += 2 * sums[15];
  for (let i = 1; i <= 13;) {
    let len = 0,
      copies = 1;
    while (freq[i]) {
      copies *= freq[i++];
      len++;
    }
    if (len >= 3) score += len * copies;
    i++;
  }
  return score;
}
let cases = 0,
  perfect = 0;
for (let a = 0; a < 49; a++)
  for (let b = a + 1; b < 50; b++)
    for (let c = b + 1; c < 51; c++)
      for (let d = c + 1; d < 52; d++) {
        const cards = [deck[a], deck[b], deck[c], deck[d]];
        const flush = cards.every((x) => x.suit === cards[0].suit);
        for (const starter of deck) {
          if (cards.includes(starter)) continue;
          const base = independent(cards, starter);
          for (const isCrib of [false, true]) {
            const expected =
              base +
              (flush
                ? cards[0].suit === starter.suit
                  ? 5
                  : isCrib
                    ? 0
                    : 4
                : 0);
            const actual = scoreShow({ cards, starter, isCrib }).total;
            if (actual !== expected)
              throw Error(
                JSON.stringify({ cards, starter, isCrib, actual, expected }),
              );
            if (actual === 29 && !isCrib) perfect++;
            cases++;
          }
        }
      }
if (cases !== 25989600 || perfect !== 4) throw Error('Coverage mismatch');
console.log({ cases, perfect });

// Suits have no effect during pegging. Use a different suit for each
// occurrence of a rank, and enumerate every prefix up to eight cards.
let plays = 0;
const before = [],
  used = new Uint8Array(14);
function verifyPlay(count) {
  if (before.length === 8) return;
  for (let rank = 1; rank <= 13; rank++) {
    const next = count + Math.min(rank, 10);
    if (next > 31) break;
    if (used[rank] === 4) continue;
    const card = deck[rank - 1 + 13 * used[rank]];
    let expected = next === 15 || next === 31 ? 2 : 0;
    let repeats = 1,
      bits = 1 << rank,
      lo = rank,
      hi = rank,
      run = 0;
    for (let i = before.length - 1; i >= 0 && before[i].rank === rank; i--)
      repeats++;
    expected += repeats * (repeats - 1);
    for (let i = before.length - 1; i >= 0; i--) {
      const value = before[i].rank;
      if (bits & (1 << value)) break;
      bits |= 1 << value;
      lo = Math.min(lo, value);
      hi = Math.max(hi, value);
      if (hi - lo >= 2 && hi - lo === before.length - i) run = hi - lo + 1;
    }
    expected += run;
    const actual = tallyForPlay(before, card).total;
    if (actual !== expected)
      throw Error(JSON.stringify({ before, card, expected, actual }));
    plays++;
    if (next < 31) {
      used[rank]++;
      before.push(card);
      verifyPlay(next);
      before.pop();
      used[rank]--;
    }
  }
}
verifyPlay(0);
console.log({ plays });
