// Le calendrier de Kora : la clé du jour en UTC, le jour de la semaine et la
// difficulté qui va avec. Aucune dépendance au moteur, pour que le post dans
// le fil (splash) reste léger.

import type { BotLevel } from './bot/src/bot';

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

export function addDays(dayKey: DayKey, days: number): DayKey {
  const date = parseDayKey(dayKey);
  date.setUTCDate(date.getUTCDate() + days);
  return utcDayKey(date);
}

// La semaine commence le lundi (UTC) : sa clé est la date de ce lundi.
export function weekKeyOf(dayKey: DayKey): DayKey {
  return addDays(dayKey, 1 - weekdayOf(dayKey));
}

// Jour de la semaine, du lundi (1) au dimanche (7).
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

const WEEKDAYS: readonly Weekday[] = [7, 1, 2, 3, 4, 5, 6];

export function weekdayOf(dayKey: DayKey): Weekday {
  const weekday = WEEKDAYS[parseDayKey(dayKey).getUTCDay()];
  if (weekday === undefined)
    throw new Error(`Jour de semaine introuvable pour ${dayKey}.`);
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
const DIFFICULTY_BY_WEEKDAY: Readonly<
  Record<Weekday, Omit<DailyDifficulty, 'tier'>>
> = {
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
