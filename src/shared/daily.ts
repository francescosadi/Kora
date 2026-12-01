// La donne du jour : une graine tirée de la date en UTC, la même table pour
// tout le monde, et des robots qui durcissent du lundi au dimanche.
//
// Tout ici est déterministe. Le client s'en sert pour jouer, le serveur pour
// rejouer la liste des coups reçue et calculer lui-même le résultat : à date
// égale, les deux obtiennent la même donne et les mêmes coups des robots.

import type { Bot } from './bot/src/bot';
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
import {
  difficultyFor,
  parseDayKey,
  type DailyDifficulty,
  type DayKey,
  type RobotSetup,
} from './week';

// Le calendrier et la difficulté vivent dans week.ts, sans le moteur.
export * from './week';

export const PLAYER_ID = 'player';
export const EBO_ID = 'ebo';
export const NANA_ID = 'nana';
export const SEAT_IDS = [PLAYER_ID, EBO_ID, NANA_ID] as const;

export type RobotId = typeof EBO_ID | typeof NANA_ID;

// Le Kora fait partie du jeu tous les jours : c'est lui qui donne son nom à l'appli.
export const DAILY_CONFIG: FapFapConfig = {
  gameId: 'fapfap',
  koraEnabled: true,
};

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
  return createDailyDealFromSeed(dayKey, dailySeed(dayKey, secret));
}

// La donne à partir d'une graine déjà calculée : le client reçoit la graine
// du serveur, sans jamais connaître le secret.
export function createDailyDealFromSeed(
  dayKey: DayKey,
  seed: string
): DailyDeal {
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
  yieldToUi?: () => Promise<void>
): Readonly<Record<RobotId, Bot<FapFapView, FapFapAction>>> {
  const make = (id: RobotId, setup: RobotSetup) =>
    createFapFapBot(
      setup.level,
      createRng(`${deal.seed}:${id}`),
      yieldToUi === undefined
        ? { samples: setup.samples }
        : { samples: setup.samples, yieldToUi }
    );
  return {
    [EBO_ID]: make(EBO_ID, deal.difficulty.ebo),
    [NANA_ID]: make(NANA_ID, deal.difficulty.nana),
  };
}
