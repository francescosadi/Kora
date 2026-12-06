// Le flair de Kora : la route de Loum à Kribi. Chaque ville s'atteint avec un
// nombre total de victoires. La route part du Moungo, monte dans les hauts
// plateaux de l'Ouest, passe le Noun, descend vers Yaoundé, puis rejoint la
// côte à Douala et finit à la plage de Kribi.

export type FlairStop = {
  readonly city: string;
  readonly wins: number;
};

export const FLAIR_ROAD: readonly FlairStop[] = [
  { city: 'Loum', wins: 0 },
  { city: 'Nkongsamba', wins: 3 },
  { city: 'Bafang', wins: 7 },
  { city: 'Dschang', wins: 12 },
  { city: 'Bamenda', wins: 20 },
  { city: 'Bafoussam', wins: 30 },
  { city: 'Foumban', wins: 45 },
  { city: 'Bafia', wins: 60 },
  { city: 'Yaoundé', wins: 80 },
  { city: 'Douala', wins: 100 },
  { city: 'Kribi', wins: 130 },
];

export type Flair = {
  readonly city: string;
  // La ville suivante et les victoires qui manquent, null au bout de la route.
  readonly next: {
    readonly city: string;
    readonly wins: number;
    readonly remaining: number;
  } | null;
  // Part du chemin vers la ville suivante, de 0 à 1 (1 au bout de la route).
  readonly progress: number;
};

export function flairFor(wins: number): Flair {
  const total = Math.max(0, Math.floor(wins));
  let index = 0;
  for (const [i, stop] of FLAIR_ROAD.entries()) {
    if (total >= stop.wins) index = i;
  }
  const here = FLAIR_ROAD[index] ?? { city: 'Loum', wins: 0 };
  const next = FLAIR_ROAD[index + 1];
  if (next === undefined) return { city: here.city, next: null, progress: 1 };
  return {
    city: here.city,
    next: { city: next.city, wins: next.wins, remaining: next.wins - total },
    progress: (total - here.wins) / (next.wins - here.wins),
  };
}
