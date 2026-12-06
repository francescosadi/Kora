// Les données de Kora dans Redis.
//
// Le serveur ne dépend que de ce petit sous-ensemble de commandes : en
// production, c'est le client Redis de Devvit ; dans les tests, une version
// en mémoire (testing/memoryStore.ts).
//
// Clés :
//   kora:day:<jour>:results      hash  joueur -> résultat validé (JSON, avec « applied »)
//   kora:day:<jour>:applied      hash  « joueur:étape » -> 1, chaque compteur incrémenté une fois
//   kora:day:<jour>:stats        hash  players, wins : joueurs et victoires du jour
//   kora:day:<jour>:comments     hash  joueur -> 1 une fois son partage publié
//   kora:posts                   hash  jour -> id du post du jour (ou « pending »)
//   kora:day:<jour>:board        zset  classement du jour
//   kora:day:<jour>:trick:<n>    hash  carte -> nombre de joueurs l'ayant jouée au pli n
//   kora:week:<lundi>:points     hash  joueur -> points de la semaine
//   kora:week:<lundi>:board      zset  classement de la semaine
//   kora:streaks:board           zset  meilleures séries
//   kora:user:<joueur>           hash  lang, lastDay, streak, bestStreak, wins, played
//   kora:names                   hash  joueur -> pseudo Reddit

import type { DayKey } from '../shared/week';

export type ZMember = { member: string; score: number };

export type KoraStore = {
  get(key: string): Promise<string | undefined>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hSet(key: string, fieldValues: { [field: string]: string }): Promise<number>;
  // Écrit le champ seulement s'il n'existe pas : 1 si écrit, 0 sinon. Atomique.
  hSetNX(key: string, field: string, value: string): Promise<number>;
  hDel(key: string, fields: string[]): Promise<number>;
  hGetAll(key: string): Promise<Record<string, string>>;
  hMGet(key: string, fields: string[]): Promise<(string | null)[]>;
  hIncrBy(key: string, field: string, value: number): Promise<number>;
  zAdd(key: string, ...members: ZMember[]): Promise<number>;
  zRange(
    key: string,
    start: number | string,
    stop: number | string,
    options?: { by: 'rank' }
  ): Promise<ZMember[]>;
  zRank(key: string, member: string): Promise<number | undefined>;
  zScore(key: string, member: string): Promise<number | undefined>;
  zCard(key: string): Promise<number>;
};

export const keys = {
  results: (day: DayKey) => `kora:day:${day}:results`,
  applied: (day: DayKey) => `kora:day:${day}:applied`,
  dayStats: (day: DayKey) => `kora:day:${day}:stats`,
  comments: (day: DayKey) => `kora:day:${day}:comments`,
  posts: () => 'kora:posts',
  dayBoard: (day: DayKey) => `kora:day:${day}:board`,
  trickPlays: (day: DayKey, trick: number) => `kora:day:${day}:trick:${trick}`,
  weekPoints: (week: DayKey) => `kora:week:${week}:points`,
  weekBoard: (week: DayKey) => `kora:week:${week}:board`,
  streakBoard: () => 'kora:streaks:board',
  user: (userId: string) => `kora:user:${userId}`,
  names: () => 'kora:names',
};

// ---------- Scores des classements ----------
//
// Un zset trie du plus petit au plus grand. Le score combine la valeur
// (points ou série), en négatif pour que le meilleur passe devant, et le
// moment où elle a été atteinte, en secondes : à valeur égale, le premier
// arrivé passe devant.

const VALUE_STEP = 1e10;
// Origine des secondes : 1er janvier 2026. 1e10 secondes font plus de 300 ans.
const EPOCH_MS = Date.UTC(2026, 0, 1);

export function rankScore(value: number, reachedAtMs: number): number {
  const seconds = Math.max(0, Math.floor((reachedAtMs - EPOCH_MS) / 1000));
  return -value * VALUE_STEP + seconds;
}

export function valueOfScore(score: number): number {
  // Math.max transforme aussi -0 en 0.
  return Math.max(0, Math.ceil(-score / VALUE_STEP));
}
