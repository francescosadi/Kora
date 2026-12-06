# Kora

Une partie quotidienne de FapFap, le jeu de plis camerounais, jouée dans un post Reddit.

Chaque jour, tout le subreddit reçoit la même donne : toi contre deux robots, Ebo et Nana. Une partie classée par jour, une série à tenir, un flair qui voyage de Loum à Kribi et un classement à gravir.

English version: [README.md](README.md).

## Captures

| Le post dans le fil | Comment jouer | La table |
|---|---|---|
| ![Le post du jour dans le fil](docs/screenshots/splash.png) | ![Le panneau Comment jouer](docs/screenshots/how-to-play.png) | ![La table](docs/screenshots/table.png) |

| Le résultat | Le classement |
|---|---|
| ![L'écran Résultat](docs/screenshots/result.png) | ![Le classement et ta semaine](docs/screenshots/leaderboard.png) |

## Comment jouer

FapFap se joue avec un paquet de 31 cartes : du 3 au 10 dans quatre motifs (Koubi, Zing, pique et trèfle), sans le 10 de pique. Chaque joueur reçoit cinq cartes, et la donne se joue en cinq plis.

1. **Fournis le motif demandé.** La première carte d'un pli donne le motif demandé. Si tu as ce motif, tu dois en jouer. Sinon, joue la carte de ton choix.
2. **La plus forte carte prend le pli.** La plus forte carte du motif demandé prend le pli et donne le contrôle : tu ouvres le pli suivant. Les cartes vont du 3, la plus faible, au 10, la plus forte, et une carte d'un autre motif ne prend jamais le pli.
3. **Seul le cinquième pli compte.** Celui qui remporte le cinquième pli gagne la donne. Prendre les quatre premiers sert seulement à garder le contrôle.
4. **Le Kora.** Quand tu ouvres le premier pli, ou le cinquième après avoir pris le quatrième, joue le 3 d'un motif que personne d'autre n'a en main : tu gagnes la donne sur-le-champ, et elle compte double.

Le jeu montre ces quatre points à la première visite, avec les cartes dessinées, et le bouton « Comment jouer » les rappelle à tout moment.

## Pourquoi c'est un jeu quotidien, fait pour Reddit

- **La même donne pour tous.** La donne du jour vient d'une graine calculée à partir de la date UTC et d'un secret. Tout le monde joue les mêmes cartes contre les mêmes robots : on peut comparer ses résultats et en parler.
- **Une difficulté qui monte dans la semaine.** Tranquille le lundi, redoutable le dimanche : les robots réfléchissent plus longtemps et jouent mieux au fil de la semaine.
- **Une partie classée par jour.** Points : 1 pour une victoire, 2 pour une victoire par Kora, 0 pour une défaite. À égalité, le premier qui a terminé passe devant.
- **Des séries et un flair.** La série compte les jours joués d'affilée. Le flair suit la route de Loum à Kribi, de ville en ville, au fil des victoires : Loum, Nkongsamba, Bafang, Dschang, Bamenda, Bafoussam, Foumban, Bafia, Yaoundé, Douala et Kribi.
- **Un partage sans rien dévoiler.** Le résultat peut être publié en commentaire, au nom du joueur et avec son accord : « Kora · Mar. 1 déc. · facile · Gagné au dernier pli · série de 5 jours », puis une lettre par pli (G P G G G). Il ne nomme jamais une carte.
- **Comment les autres ont joué.** Pour chaque pli, le résultat montre la part des joueurs qui ont joué la même carte que toi, et la part des joueurs qui ont gagné aujourd'hui.
- **Des classements.** Aujourd'hui, cette semaine (du lundi au dimanche) et meilleures séries, avec ta ligne toujours visible, et ta semaine en sept pastilles.
- **Un post chaque jour.** Une tâche planifiée publie la donne du jour à 00:05 UTC, une seule fois, dans le subreddit où l'application est installée.
- **En anglais et en français.** Chaque texte existe dans les deux langues, et le choix du joueur est enregistré.

## Architecture

Kora est une application [Devvit Web](https://developers.reddit.com/) : React 19, Tailwind 4 et Vite dans le post, Hono et Redis sur le serveur.

- **Un seul moteur des deux côtés.** Le moteur des règles de FapFap et les robots sont du TypeScript pur, sans dépendance (`src/shared/engine`, `src/shared/bot`). Le client s'en sert pour jouer, le serveur utilise exactement le même code pour vérifier.
- **Le serveur rejoue chaque partie.** Le client n'envoie que les cartes du joueur, dans l'ordre. Le serveur recrée la donne à partir de la graine, fait rejouer les robots et applique chaque coup. Un coup interdit, un coup manquant ou une donne inconnue sont refusés. Le serveur calcule lui-même le résultat et les points.
- **Des robots déterministes.** Chaque robot tire d'une source de hasard qui a sa propre graine : ses coups sont les mêmes sur le téléphone du joueur et sur le serveur. Le robot difficile découpe sa recherche en petites tranches pour que la page reste fluide.
- **Une seule partie classée par joueur et par jour**, garantie par une écriture atomique (`HSETNX`). Les mises à jour qui suivent (série, classements, statistiques) sont marquées comme appliquées une fois faites. Si le serveur s'arrête entre les deux, la requête suivante les termine, et des marqueurs garantissent que rien n'est compté deux fois.
- **Le texte de partage est fabriqué sur le serveur** à partir du résultat enregistré : on ne peut rien glisser d'autre dans le commentaire.

| Chemin | Contenu |
|---|---|
| `src/shared/` | Le moteur, les robots, la donne du jour, le texte de partage, la route du flair, les types de l'API |
| `src/server/` | Les routes, le rejeu, les données Redis, le post quotidien |
| `src/client/` | Le Splash, la table, le résultat, le classement, Comment jouer, les textes |
| `docs/maquettes/` | Les maquettes des quatre écrans |

## Ce qui vient de Flatta, et ce qui a été fait pendant le concours

Kora reprend des parties de Flatta, une application de jeux de cartes camerounais du même auteur :

- les règles de FapFap, le moteur des règles et les trois niveaux de robots, avec leurs tests ;
- le dessin des faces et du dos ndop, les formes des motifs, la palette et les polices.

Tout le reste a été fait pendant le concours, à partir du 29 novembre 2026 : la donne du jour et sa graine, la difficulté de la semaine, le client Devvit Web et ses écrans, le rejeu sur le serveur, les classements, les séries et le flair, le commentaire de partage, le post quotidien, Comment jouer et les textes dans les deux langues. Les commentaires du moteur et des robots ont été débarrassés de tout ce qui était propre à Flatta.

## Commandes

- `npm run dev` : lance un essai (playtest) sur Reddit.
- `npm run build` : construit le client et le serveur.
- `npm test` : lance les tests (moteur, robots, donne du jour, serveur, texte de partage, flair, textes).
- `npm run type-check` : vérifie les types TypeScript.
- `npm run lint` : lance ESLint.
- `npm run cards` : redessine les cartes SVG de `src/client/cards/`.

## Le secret de la graine

La graine de chaque jour mêle la date à un secret : personne ne peut calculer à l'avance les donnes des jours suivants. Une fois l'application envoyée, règle-le une fois avec :

```sh
npx devvit settings set seedSecret
```

D'ici là, le serveur utilise une valeur de développement publique et écrit un avertissement dans ses journaux, jamais la valeur elle-même.

## Limites connues

- La partie se joue dans le navigateur, avec la donne complète du jour. Un joueur curieux peut lire les mains des robots dans les outils de développement du navigateur. Le serveur rejoue chaque coup et calcule lui-même le score : le score ne peut pas être truqué, mais les cartes cachées ne le sont pas vraiment.
- Le flair vit dans le jeu. Il n'est pas encore posé comme flair Reddit du joueur dans le subreddit.
- Si le serveur s'arrête au milieu des mises à jour qui suivent une partie, l'une d'elles peut être perdue. Elle n'est jamais comptée deux fois.
- La publication du commentaire au nom du joueur dépend de la permission accordée par Reddit. Si elle est refusée, le texte est copié et le post s'ouvre, pour le coller soi-même.

## Licence

MIT, voir `LICENSE`. Ce projet est parti du modèle React de Devvit publié par Reddit (BSD-3-Clause), voir `NOTICE`.
