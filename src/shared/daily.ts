// La donne du jour : une graine tirée de la date en UTC, la même table pour
// tout le monde, et des robots qui durcissent du lundi au dimanche.
//
// Tout ici est déterministe. Le client s'en sert pour jouer, le serveur pour
// rejouer la liste des coups reçue et calculer lui-même le résultat : à date
// égale, les deux obtiennent la même donne et les mêmes coups des robots.

import type { BotLevel, Bot } from './bot/src/bot';
import { createFapFapBot } from './bot/src/fapfap/levels';
import { createRng } from './engine/core/src/random';
import { sha256Hex } from './engine/core/src/sha256';
import {
  fapfapEngine,
  type FapFapAction,
  type FapFapConfig,
  type FapFapState,
  type FapFapView,
} from './engine/fapfap/src/index';

export const PLAYER_ID = 'player';
export const EBO_ID = 'ebo';
export const NANA_ID = 'nana';
export const SEAT_IDS = [PLAYER_ID, EBO_ID, NANA_ID] as const;

export type RobotId = typeof EBO_ID | typeof NANA_ID;

// Le Kora fait partie du jeu tous les jours : c'est lui qui donne son nom à l'appli.
export const DAILY_CONFIG: FapFapConfig = { gameId: 'fapfap', koraEnabled: true };

// ---------- La date ----------

// Clé d'un jour, au format AAAA-MM-JJ, toujours en UTC : un joueur de Douala
// et un joueur de Seattle jouent la même donne au même instant.
export type DayKey = string;

const DAY_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function utcDayKey(date: Date): DayKey {
  return date.toISOString().slice(0, 10);
}

// Refuse une clé mal formée ou une date qui n'existe pas (2026-02-30).
export function parseDayKey(dayKey: DayKey): Date {
  const match = DAY_KEY_PATTERN.exec(dayKey);
  if (match === null) {
    throw new Error(`Jour invalide : ${dayKey}. Format attendu : AAAA-MM-JJ.`);
  }
  const date = new Date(`${dayKey}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || utcDayKey(date) !== dayKey) {
    throw new Error(`Jour invalide : ${dayKey}.`);
  }
  return date;
}

// Jour de la semaine, du lundi (1) au dimanche (7).
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

const WEEKDAYS: readonly Weekday[] = [7, 1, 2, 3, 4, 5, 6];

export function weekdayOf(dayKey: DayKey): Weekday {
  const weekday = WEEKDAYS[parseDayKey(dayKey).getUTCDay()];
  if (weekday === undefined) throw new Error(`Jour de semaine introuvable pour ${dayKey}.`);
  return weekday;
}

// ---------- La difficulté ----------

export type RobotSetup = {
  readonly level: BotLevel;
  // Donnes simulées par coup, pour le niveau difficile seulement. Plus il y
  // en a, mieux il joue, et plus il réfléchit longtemps.
  readonly samples: number;
};

export type DailyDifficulty = {
  // De 1 (lundi, facile) à 7 (dimanche, redoutable).
  readonly tier: Weekday;
  readonly ebo: RobotSetup;
  readonly nana: RobotSetup;
};

const HARD_SAMPLES = 60;

function robot(level: BotLevel, samples = HARD_SAMPLES): RobotSetup {
  return { level, samples };
}

// Une marche par jour : d'abord un seul robot monte d'un cran, puis l'autre
// le rejoint, et le week-end le niveau difficile réfléchit de plus en plus.
const DIFFICULTY_BY_WEEKDAY: Readonly<Record<Weekday, Omit<DailyDifficulty, 'tier'>>> = {
  1: { ebo: robot('facile'), nana: robot('facile') },
  2: { ebo: robot('facile'), nana: robot('moyen') },
  3: { ebo: robot('moyen'), nana: robot('moyen') },
  4: { ebo: robot('moyen'), nana: robot('difficile', 30) },
  5: { ebo: robot('difficile', 30), nana: robot('difficile', 30) },
  6: { ebo: robot('difficile', 60), nana: robot('difficile', 60) },
  7: { ebo: robot('difficile', 120), nana: robot('difficile', 120) },
};

export function difficultyFor(dayKey: DayKey): DailyDifficulty {
  const tier = weekdayOf(dayKey);
  return { tier, ...DIFFICULTY_BY_WEEKDAY[tier] };
}

// ---------- La graine et la donne ----------

// Secret de développement, public, qui ne sert qu'en local tant que le
// serveur ne fournit pas la graine. En production, le serveur lit le vrai
// secret dans le réglage secret « seedSecret » de Devvit.
export const DEV_SEED_SECRET = 'kora-dev-only';

// La graine du jour. Le secret, gardé côté serveur, empêche de calculer à
// l'avance les donnes des jours suivants ; sans lui, la graine ne dépend que
// de la date. Le résultat est en hexadécimal, l'alphabet qu'attend createRng.
export function dailySeed(dayKey: DayKey, secret = ''): string {
  parseDayKey(dayKey);
  return sha256Hex(`kora:${secret}:${dayKey}`);
}

export type DailyDeal = {
  readonly dayKey: DayKey;
  readonly seed: string;
  // Ordre de la table, à partir du joueur qui ouvre le premier pli.
  readonly players: readonly string[];
  readonly state: FapFapState;
  readonly difficulty: DailyDifficulty;
};

// Une donne réglée d'avance par une revendication ou une reboxe ne laisse rien
// à jouer. Dans ce cas, on tire la variante suivante de la même graine, jusqu'à
// une donne qui se joue pli par pli. À trois joueurs, environ 8 % des donnes
// s'arrêtent à la distribution (mesuré sur 20 000 graines) : 32 essais
// ratés de suite n'arriveront jamais en pratique.
const MAX_DEAL_ATTEMPTS = 32;

const DAY_MS = 24 * 60 * 60 * 1000;

// Qui ouvre le premier pli tourne d'un siège chaque jour : le joueur, puis
// Ebo, puis Nana, et ainsi de suite. Deux jours de suite n'ont jamais le
// même premier joueur.
export function firstSeatIndex(dayKey: DayKey): number {
  const dayNumber = Math.round(parseDayKey(dayKey).getTime() / DAY_MS);
  return dayNumber % SEAT_IDS.length;
}

export function createDailyDeal(dayKey: DayKey, secret = ''): DailyDeal {
  const seed = dailySeed(dayKey, secret);
  const difficulty = difficultyFor(dayKey);
  const rotation = firstSeatIndex(dayKey);
  const players = [...SEAT_IDS.slice(rotation), ...SEAT_IDS.slice(0, rotation)];
  for (let attempt = 0; attempt < MAX_DEAL_ATTEMPTS; attempt++) {
    const dealSeed = `${seed}:deal:${attempt}`;
    const state = fapfapEngine.createGame(DAILY_CONFIG, players, dealSeed);
    if (!fapfapEngine.isFinished(state)) {
      return { dayKey, seed, players, state, difficulty };
    }
  }
  throw new Error(`Aucune donne jouable trouvée pour ${dayKey}.`);
}

// Les deux robots du jour. Chacun a son propre fil de hasard, tiré de la
// graine : en rejouant les mêmes coups du joueur, le serveur retrouve
// exactement les mêmes coups des robots.
//
// yieldToUi, côté client seulement : le robot difficile s'interrompt toutes
// les quelques millisecondes pour laisser l'écran respirer. Ses coups restent
// identiques, avec ou sans ces pauses.
export function createDailyRobots(
  deal: DailyDeal,
  yieldToUi?: () => Promise<void>,
): Readonly<Record<RobotId, Bot<FapFapView, FapFapAction>>> {
  const make = (id: RobotId, setup: RobotSetup) =>
    createFapFapBot(
      setup.level,
      createRng(`${deal.seed}:${id}`),
      yieldToUi === undefined ? { samples: setup.samples } : { samples: setup.samples, yieldToUi },
    );
  return {
    [EBO_ID]: make(EBO_ID, deal.difficulty.ebo),
    [NANA_ID]: make(NANA_ID, deal.difficulty.nana),
  };
}
