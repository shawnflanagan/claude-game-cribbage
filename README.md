# Cribbage

[Play Cribbage](https://shawnflanagan.github.io/claude-game-cribbage/)

Play six-card cribbage against a computer, with a live pegboard, original illustrated cards, and optional hints. First to 121 wins.

![Cribbage at the discard step](docs/screenshots/desktop-discard.png)

## At the table

- Choose two cards, then press **Send to crib**. The dealer scores the crib. Tap a selected card again to change your mind.
- During pegging, play any enabled card. A dot below each played card shows who played it. Blue is you and red is the computer. The table handles “Go” and resets the count automatically.
- Use **Hint** for a suggestion. It only sees the information available to you. For a discard it shows the average value of the four cards you would keep across all 46 possible starters.
- During the show, select a scoring combination to highlight the cards that earned it. Press **Continue** to move on.
- Open **Game log** for the latest plays and your record. **Settings** lets you change the speed, felt, sound and opponent. Standard uses strategy. Casual chooses random legal actions.
- Your current game and settings stay in this browser when local storage is available. Saves are separate for different sites, profiles and local copies. Unconfirmed card selections and open panels are temporary.

## Build and play

Use Node 24 and the pnpm version in package.json.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

For a self-contained copy run `pnpm offline` and open `dist/Cribbage.html` in a browser. For a normal web deployment use `pnpm build` and serve the contents of `dist/`. The included GitHub Pages workflow sets BASE_PATH for project sites.

## Verification

```sh
pnpm check
pnpm exec playwright install chromium
pnpm test:e2e
pnpm audit:rules
```

See the [engine, opponent and save review](docs/review.md) for the independent audit, fixes and limits. To reproduce a deal in a fresh browser profile use `?seed=1`. Existing browser saves take priority.

| Pegging                                          | Alternate felt                                              |
| ------------------------------------------------ | ----------------------------------------------------------- |
| ![Pegging](docs/screenshots/desktop-pegging.png) | ![Midnight felt](docs/screenshots/desktop-dark-pegging.png) |

| Phone                                          | Scoring                                  | Alternate felt                                       |
| ---------------------------------------------- | ---------------------------------------- | ---------------------------------------------------- |
| ![Discard](docs/screenshots/phone-discard.png) | ![Show](docs/screenshots/phone-show.png) | ![Midnight](docs/screenshots/phone-dark-discard.png) |

## Project layout

- `src/engine/` owns rules, seeded deals, replay and scoring.
- `src/opponent/` makes decisions from the player's restricted view.
- `src/ui/` renders the event history and handles sound, presentation, hints and browser storage.
- `scripts/` contains the offline packager and independent scoring checks.
