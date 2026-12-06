# Kora

A daily game of FapFap, the Cameroonian trick-taking card game, played inside a Reddit post.

Every day, everyone on the subreddit gets the same deal: you against two bots, Ebo and Nana. One ranked game a day, a streak to keep, a flair that travels from Loum to Kribi, and a leaderboard to climb.

Version française : [LISEZMOI.md](LISEZMOI.md).

## Screenshots

| The post in the feed | How to play | The table |
|---|---|---|
| ![The daily post in the feed](docs/screenshots/splash.png) | ![The How to play panel](docs/screenshots/how-to-play.png) | ![The table](docs/screenshots/table.png) |

| The result | The leaderboard |
|---|---|
| ![The result screen](docs/screenshots/result.png) | ![The leaderboard and your week](docs/screenshots/leaderboard.png) |

## How to play

FapFap uses a 31-card deck: 3 to 10 in four suits (Koubi, Zing, spades and clubs), without the 10 of spades. Each player gets five cards, and a deal is played over five tricks.

1. **Follow the suit led.** The first card of a trick sets the suit led. If you hold that suit, you must play it. If not, play any card.
2. **The highest card takes the trick.** The highest card of the suit led takes the trick and gives control: you lead the next trick. Cards rank from 3 (lowest) to 10 (highest), and a card of another suit never takes the trick.
3. **Only the fifth trick counts.** Whoever takes the fifth trick wins the deal. Taking the first four is only a way to keep control.
4. **The Kora.** When you lead the first trick, or the fifth after taking the fourth, lead the 3 of a suit that nobody else holds: you win the deal on the spot, and it counts double.

The game shows these four points on the first visit, with the cards drawn, and the "How to play" button brings them back at any time.

## Why it is a daily game, made for Reddit

- **The same deal for everyone.** The deal of the day comes from a seed computed from the UTC date and a secret. Everyone plays the same cards against the same bots, so results can be compared and talked about.
- **A difficulty that climbs during the week.** Gentle on Monday, fearsome on Sunday: the bots think longer and play better as the week goes on.
- **One ranked game a day.** Points: 1 for a win, 2 for a win by Kora, 0 for a loss. Ties go to whoever finished first.
- **Streaks and a flair.** The streak counts the days played in a row. The flair follows the road from Loum to Kribi, one Cameroonian town after another, as total wins grow: Loum, Nkongsamba, Bafang, Dschang, Bamenda, Bafoussam, Foumban, Bafia, Yaoundé, Douala and Kribi.
- **Sharing without spoilers.** The result can be posted as a comment, in the player's name and with their consent: "Kora · Tue 1 Dec · easy · Won on the last trick · 5-day streak", then one letter per trick (W L W W W). It never names a card.
- **How the others played.** For each trick, the result shows the share of players who played the same card as you, and the share of players who won today.
- **Leaderboards.** Today, this week (Monday to Sunday) and best streaks, with your own row always visible, and your week as seven dots.
- **A post every day.** A scheduled task posts the deal of the day at 00:05 UTC, once, in the subreddit where the app is installed.
- **English and French.** Every text exists in both languages, and the player's choice is saved.

## Architecture

Kora is a [Devvit Web](https://developers.reddit.com/) app: React 19, Tailwind 4 and Vite in the post, Hono and Redis on the server.

- **One engine on both sides.** The FapFap rules engine and the bots are plain TypeScript with no dependencies (`src/shared/engine`, `src/shared/bot`). The client uses them to play, the server uses the very same code to check.
- **The server replays every game.** The client only sends the player's cards, in order. The server rebuilds the deal from the seed, lets the bots play again, and applies each move. An illegal move, a missing move or an unknown deal is refused. The server computes the result and the points itself.
- **Deterministic bots.** Each bot draws from its own seeded random source, so its moves are the same on the player's phone and on the server. The hard bot splits its search into small slices so the page stays responsive.
- **One ranked game per player per day**, enforced by an atomic write (`HSETNX`). The updates that follow (streak, leaderboards, statistics) are flagged as applied once done. If the server stops in between, the next request finishes them, and markers make sure nothing is counted twice.
- **The share text is built on the server** from the recorded result, so nothing else can be slipped into the comment.

| Path | Contents |
|---|---|
| `src/shared/` | The engine, the bots, the daily deal, the share text, the flair road, the API types |
| `src/server/` | The routes, the replay, the Redis data, the daily post |
| `src/client/` | The splash, the table, the result, the leaderboard, How to play, the texts |
| `docs/maquettes/` | The mock-ups of the four screens |

## What comes from Flatta, and what was built for the contest

Kora reuses parts of Flatta, an app for Cameroonian card games by the same author:

- the FapFap rules, the rules engine and the three bot levels, with their tests;
- the drawing of the card faces and of the ndop back, the suit shapes, the palette and the fonts.

Everything else was built during the contest, from 29 November 2026: the daily deal and its seed, the weekly difficulty, the Devvit Web client and its screens, the server replay, the leaderboards, streaks and flair, the share comment, the daily post, How to play and the texts in both languages. The engine and bot comments were cleaned of everything specific to Flatta.

## Commands

- `npm run dev`: starts a playtest on Reddit.
- `npm run build`: builds the client and the server.
- `npm test`: runs the tests (engine, bots, daily deal, server, share text, flair, texts).
- `npm run type-check`: checks the TypeScript types.
- `npm run lint`: runs ESLint.
- `npm run cards`: redraws the card SVG files in `src/client/cards/`.

## Daily seed secret

The seed of each day mixes the date with a secret, so nobody can compute the deals of the coming days in advance. Once the app is uploaded, set it once with:

```sh
npx devvit settings set seedSecret
```

Until then, the server uses a public development value and logs a warning, never the value itself.

## Known limitations

- The game is played in the browser, with the full deal of the day. A curious player can read the bots' hands in the browser's developer tools. The server replays every move and computes the score itself, so the score cannot be faked, but the hidden cards are not truly hidden.
- The flair lives in the game. It is not yet set as the player's Reddit flair in the subreddit.
- If the server stops in the middle of the updates that follow a game, one of them can be lost. It is never counted twice.
- Posting the comment in the player's name depends on Reddit's permission. When it is refused, the text is copied and the post opens, so it can be pasted.

## Licence

MIT, see `LICENSE`. This project started from Reddit's Devvit React starter (BSD-3-Clause), see `NOTICE`.
