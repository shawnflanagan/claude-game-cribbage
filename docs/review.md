# Rules, opponent and saved-game review

Reviewed the game based on commit `b1101e2` of Shawn Flanagan’s claude-game-cribbage repository.

## Scoring and turn order

No scoring differences were found in the independent enumeration. The existing engine was retained. Run `pnpm audit:rules` to repeat the following checks.

| Check                                                                           |             Coverage | Result                                 |
| ------------------------------------------------------------------------------- | -------------------: | -------------------------------------- |
| Four cards and a distinct starter, as both a hand and a crib                    |    25,989,600 scores | Matched, including four 29-point hands |
| Pegging scores by rank, for prefixes of one to eight cards valued at 31 or less | 12,892,167 sequences | Matched                                |

For hands, the cross-check counts fifteens by dynamic programming, pairs by rank frequency, and runs by the product of rank multiplicities. It checks flushes separately for hands and cribs, and verifies nobs. For pegging it examines repeated ranks and distinct suffixes whose rank span matches their length. Suits do not affect pegging scores. This enumeration checks the immediate tally for the last card. Separate engine tests cover Go, last card, dealer rotation, the order of scoring, and immediate wins.

A presentation bug moved both back pegs whenever either player scored. Each back peg now remembers its own player’s last score. The table also displays starting scores correctly. The end-of-game breakdown counts only the points that moved the pegs up to 121. The game log keeps the full value of the winning combination.

## Computer opponent

The standard opponent previously favored a fifteen or 31 even when another play could win immediately. For example, after 2 and 3, playing a ten scores two for fifteen. At 118, playing a four wins with a three-card run. The opponent now considers the highest immediate tally first and uses its earlier preferences to resolve ties.

The opponent receives its own hand, public cards, scores and legal actions. Its discard evaluation averages the kept hand across possible starters and estimates the crib contribution. It does not model every possible opposing discard or future reply. The hints use this same strategy. Casual mode deliberately picks random legal moves.

## Saved games and records

The engine can resolve an entire round before the player has seen the count. Previously, restoring a save revealed every pending event, skipping unfinished scoring. New saves include the position in the event history and the number of combinations counted. The game still rebuilds the engine by replaying accepted actions. Version 1 saves without the new position open fully revealed as before.

The loader rejects illegal action histories, impossible starting scores, invalid presentation positions and inconsistent win records. Tests restore a full game at each reveal, check the next pause, and exercise blocked storage. The browser tests reload a scored hand, review a combination and confirm a new deal. Complete desktop and phone runs with the same deal and hints both finished 121–107 in eight rounds and retained the result after reload.

Browser storage is local and can be cleared or blocked. Avoid playing the same save in two tabs at once because the most recent write wins. Each new game has an independent ID, so two sessions with the same seed and number of actions can both count toward the record. Legacy saves retain the old key to avoid counting them twice.
