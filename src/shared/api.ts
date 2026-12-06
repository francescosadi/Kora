// Ce que se disent le client et le serveur. Les mêmes types des deux côtés.

import type { FapFapReason } from './engine/fapfap/src/index';
import type { DayKey, Weekday } from './week';

export type Lang = 'en' | 'fr';

export function isLang(value: unknown): value is Lang {
  return value === 'en' || value === 'fr';
}

// 0 pour une défaite, 1 pour une victoire, 2 pour une victoire par Kora.
export type Points = 0 | 1 | 2;

// Un pli joué par le joueur : son numéro, et s'il l'a remporté. Le partage
// s'en sert sans jamais dévoiler de carte.
export type TrickLine = {
  readonly number: number;
  readonly won: boolean;
};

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
  // Les plis du joueur, dans l'ordre de ses coups.
  readonly tricks: readonly TrickLine[];
};

// La part des joueurs qui ont joué la même carte que toi à un pli, toi
// compris. percent est arrondi à l'unité.
export type TrickShare = {
  readonly trick: number;
  readonly percent: number;
  readonly players: number;
};

// Les chiffres du jour, pour tous : combien ont joué, combien ont gagné.
export type DayStats = {
  readonly players: number;
  readonly wins: number;
  // Part des joueurs du jour qui ont gagné, arrondie à l'unité.
  readonly wonPercent: number;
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
  // Pli par pli, la part des joueurs qui ont joué comme toi ; null tant que
  // la partie du jour n'est pas jouée.
  readonly sameAsYou: readonly TrickShare[] | null;
  readonly stats: PlayerStats;
  readonly day: DayStats;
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
  readonly sameAsYou: readonly TrickShare[];
  readonly stats: PlayerStats;
  readonly day: DayStats;
};

// POST /api/comment : publie le texte de partage au nom du joueur, sur le
// post du jour. Le serveur fabrique le texte à partir du résultat enregistré.
export type CommentRequest = {
  readonly dayKey: DayKey;
  readonly lang: Lang;
};

export type CommentResponse = {
  readonly status: 'ok';
  // true quand le commentaire du jour avait déjà été publié.
  readonly alreadyPosted: boolean;
};

// GET /api/leaderboard
export type LeaderboardEntry = {
  readonly rank: number;
  readonly username: string;
  // Points du jour ou de la semaine, ou meilleure série.
  readonly score: number;
  // Total des victoires, qui donne le flair (shared/flair.ts).
  readonly wins: number;
};

export type Board = {
  readonly top: readonly LeaderboardEntry[];
  readonly me: LeaderboardEntry | null;
  readonly total: number;
};

// Un jour de la semaine du joueur. « today » : pas encore joué aujourd'hui ;
// « upcoming » : jour à venir ; « missed » : jour passé sans partie.
export type WeekDayStatus = 'won' | 'lost' | 'missed' | 'today' | 'upcoming';

export type WeekDay = {
  readonly dayKey: DayKey;
  readonly tier: Weekday;
  readonly status: WeekDayStatus;
};

export type LeaderboardResponse = {
  readonly status: 'ok';
  readonly dayKey: DayKey;
  readonly weekKey: DayKey;
  readonly today: Board;
  readonly week: Board;
  // Meilleures séries.
  readonly streaks: Board;
  // Du lundi au dimanche.
  readonly myWeek: readonly WeekDay[];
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
  // Partage demandé sans partie enregistrée ce jour-là.
  | 'not_played'
  // Reddit a refusé ou n'a pas pu publier le commentaire.
  | 'comment_failed'
  | 'server_error';

export type ErrorResponse = {
  readonly status: 'error';
  readonly code: ErrorCode;
  readonly message: string;
};
