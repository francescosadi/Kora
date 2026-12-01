// Ce que se disent le client et le serveur. Les mêmes types des deux côtés.

import type { FapFapReason } from './engine/fapfap/src/index';
import type { DayKey, Weekday } from './week';

export type Lang = 'en' | 'fr';

export function isLang(value: unknown): value is Lang {
  return value === 'en' || value === 'fr';
}

// 0 pour une défaite, 1 pour une victoire, 2 pour une victoire par Kora.
export type Points = 0 | 1 | 2;

// Le résultat validé d'une partie, calculé par le serveur.
export type DayResult = {
  readonly dayKey: DayKey;
  readonly won: boolean;
  readonly reason: FapFapReason;
  // Gagnant de la manche : « player », « ebo » ou « nana ».
  readonly winnerId: string | null;
  readonly points: Points;
  // Fin de la partie, en millisecondes depuis 1970 : départage les égalités.
  readonly finishedAt: number;
  // Les cartes jouées par le joueur, dans l'ordre.
  readonly moves: readonly string[];
};

export type PlayerStats = {
  // Jours joués d'affilée, jusqu'à aujourd'hui ou hier.
  readonly streak: number;
  readonly bestStreak: number;
  readonly wins: number;
  readonly played: number;
};

// GET /api/today
export type TodayResponse = {
  readonly status: 'ok';
  readonly dayKey: DayKey;
  readonly tier: Weekday;
  readonly seed: string;
  readonly loggedIn: boolean;
  readonly username: string | null;
  // Langue enregistrée pour ce joueur, null s'il n'en a jamais choisi.
  readonly lang: Lang | null;
  // Résultat déjà validé aujourd'hui, null s'il n'a pas encore joué.
  readonly result: DayResult | null;
  readonly stats: PlayerStats;
};

// POST /api/finish
export type FinishRequest = {
  readonly dayKey: DayKey;
  // Les cartes jouées par le joueur, dans l'ordre. Les coups des robots se
  // recalculent sur le serveur.
  readonly moves: readonly string[];
};

export type FinishResponse = {
  readonly status: 'ok';
  // true quand la partie du jour était déjà enregistrée : rien n'a changé.
  readonly alreadyRecorded: boolean;
  readonly result: DayResult;
  readonly stats: PlayerStats;
};

// GET /api/leaderboard
export type LeaderboardEntry = {
  readonly rank: number;
  readonly username: string;
  // Points du jour ou de la semaine, ou meilleure série.
  readonly score: number;
};

export type Board = {
  readonly top: readonly LeaderboardEntry[];
  readonly me: LeaderboardEntry | null;
  readonly total: number;
};

export type LeaderboardResponse = {
  readonly status: 'ok';
  readonly dayKey: DayKey;
  readonly weekKey: DayKey;
  readonly today: Board;
  readonly week: Board;
  readonly streaks: Board;
};

// POST /api/lang
export type LangRequest = { readonly lang: Lang };
export type LangResponse = { readonly status: 'ok'; readonly lang: Lang };

export type ErrorCode =
  // Visiteur non connecté à Reddit.
  | 'not_logged_in'
  // Corps de requête illisible.
  | 'bad_request'
  // Date mal formée.
  | 'invalid_day'
  // Date qu'on ne peut plus (ou pas encore) classer.
  | 'day_closed'
  // Un coup du joueur n'est pas permis à ce moment de la partie.
  | 'illegal_move'
  // La liste s'arrête avant la fin de la partie.
  | 'incomplete_moves'
  // La liste continue après la fin de la partie.
  | 'extra_moves'
  | 'server_error';

export type ErrorResponse = {
  readonly status: 'error';
  readonly code: ErrorCode;
  readonly message: string;
};
