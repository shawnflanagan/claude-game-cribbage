# Cribbage

[Play Cribbage](https://cribbage.shawnflanagan.com/) · [Find a match or invite a friend](https://cribbage.shawnflanagan.com/#online) · [GitHub Pages](https://shawnflanagan.github.io/claude-game-cribbage/)

Play six-card cribbage against a friend, an anonymous opponent or the computer. Follow the pegs and review how each hand scores. First to 121 wins.

![Cribbage at the discard step](docs/screenshots/desktop-discard.png)

## Play online

Choose **Online** for a game against another person. No account or name is required.

- **Find a match** pairs you with another person looking for a public game. You can **Play computer while waiting**. Choose **In queue** to cancel. When a match starts, your solo game pauses.
- **Invite a friend** gives you a private link. The first guest to press **Join game** takes the second seat. Use separate browsers or devices.
- Each player sees their own cards and can review the show at their own pace. The server deals, checks every move and scores the game. You can request a rematch when the game ends.
- Reload the same site in the same browser to reconnect. **Table → Leave table** ends the match for both players. Tables expire after 24 hours without a game action. Your solo record stays separate.

![The public and private game options](docs/screenshots/desktop-online.png)

## At the table

- Choose two cards, then press **Send to crib**. The dealer scores the crib. Tap a selected card again to change your mind.
- During pegging, play any enabled card. A dot below each played card shows who played it. Blue is you and red is your opponent. The table handles “Go” and resets the count automatically.
- Against the computer, use **Hint** for a suggestion. It only sees the information available to you. For a discard it shows the average value of the four cards you would keep across all 46 possible starters.
- During the show, select a scoring combination to highlight the cards that earned it. Press **Continue** to move on.
- Open **Game log** for the latest plays and your record. **Settings** lets you change the speed, felt, sound and opponent. Standard uses strategy. Casual chooses random legal actions.
- Your current game and settings stay in this browser when local storage is available. Saves are separate for different sites, profiles and local copies. Unconfirmed card selections and open panels are temporary.

## Build and play

Use Node 24 and the pnpm version in package.json.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

The development server shares a temporary SQLite database between local browsers. Run `pnpm preview:online` to test the production Worker and interface on port 4173. Restarting either local server clears its online tables.

For a self-contained computer game run `pnpm offline` and open `dist/Cribbage.html`. Its Online button opens the hosted site and requires internet access.

GitHub Pages publishes the static frontend on updates to main. The game server and custom-domain site share a separate deployment. Run `pnpm build:online` to produce `dist/worker/index.js`. Use a D1 binding named `DB` and apply the migrations in `drizzle/` in order. See [online play](docs/adr/0005-online-tables.md) for details.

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
- `src/server/` handles anonymous tables, validation, matching and private views.
- `src/shared/` defines the browser and server message format.
- `src/ui/` renders the event history and handles sound, presentation, hints and browser storage.
- `scripts/` contains the offline packager and independent scoring checks.
