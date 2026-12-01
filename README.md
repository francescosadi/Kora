## Kora

A daily game of FapFap, the Cameroonian trick-taking card game, played inside a Reddit post.

Everyone gets the same deal each day: you against two bots, Ebo and Nana, with a 31-card deck from 3 to 10. The deal comes from a seed computed from the UTC date, and the bots get tougher from Monday (easy) to Sunday (fearsome). One ranked game per player per day.

Built with [Devvit Web](https://developers.reddit.com/): React, Tailwind and Vite for the client, Hono for the server.

![The 31 FapFap cards and the ndop back](src/client/cards/back-ndop.svg)

## Commands

- `npm run dev`: starts a playtest on Reddit.
- `npm run build`: builds the client and the server.
- `npm test`: runs the tests (rules engine, bots, daily deal, cards).
- `npm run type-check`: checks the TypeScript types.
- `npm run lint`: runs ESLint.
- `npm run cards`: redraws the card SVG files in `src/client/cards/`.

## Daily seed secret

The seed of each day mixes the date with a secret, so nobody can compute the deals of the coming days in advance. Once the app is uploaded, set it once with:

```sh
npx devvit settings set seedSecret
```

Until then, local play uses a public development value.

## Known limitations

- The game is played in the browser, with the full deal of the day. A curious player can read the bots' hands of the day in the browser's developer tools. The server replays every move and computes the score itself, so the score cannot be faked, but the hidden cards are not truly hidden.

## Licence

MIT, see `LICENSE`. This project started from Reddit's Devvit React starter (BSD-3-Clause), see `NOTICE`.
