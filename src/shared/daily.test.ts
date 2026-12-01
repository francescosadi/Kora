import { describe, expect, it } from 'vitest';
import {
  createDailyDeal,
  createDailyRobots,
  dailySeed,
  difficultyFor,
  parseDayKey,
  PLAYER_ID,
  SEAT_IDS,
  utcDayKey,
  weekdayOf,
  type DailyDeal,
} from './daily';
import { fapfapEngine, type FapFapState } from './engine/fapfap/src/index';

// Les mains distribuées, siège par siège, en texte : deux donnes identiques
// donnent la même empreinte.
function fingerprint(deal: DailyDeal): string {
  return deal.state.seats
    .map((seat) => `${seat.id}=${seat.hand.map((card) => card.id).join(',')}`)
    .join(' | ');
}

function addDays(dayKey: string, days: number): string {
  const date = parseDayKey(dayKey);
  date.setUTCDate(date.getUTCDate() + days);
  return utcDayKey(date);
}

// Le joueur joue toujours sa carte jouable la plus faible ; les robots jouent
// leur coup. Sert à vérifier qu'une partie complète se rejoue à l'identique.
async function playThrough(
  deal: DailyDeal,
  yieldToUi?: () => Promise<void>
): Promise<FapFapState> {
  const robots = createDailyRobots(deal, yieldToUi);
  let state = deal.state;
  for (let guard = 0; !fapfapEngine.isFinished(state) && guard < 40; guard++) {
    const current = state.turn === null ? undefined : state.seats[state.turn];
    if (current === undefined) break;
    const legal = fapfapEngine.legalActions(state, current.id);
    const first = legal[0];
    if (first === undefined) break;
    const action =
      current.id === PLAYER_ID
        ? first
        : await (current.id === 'ebo' ? robots.ebo : robots.nana).chooseAction(
            fapfapEngine.viewFor(state, current.id),
            legal,
            0
          );
    state = fapfapEngine.applyAction(state, current.id, action);
  }
  return state;
}

describe('la date du jour', () => {
  it('prend le jour en UTC, pas en heure locale', () => {
    expect(utcDayKey(new Date('2026-12-01T23:30:00-05:00'))).toBe('2026-12-02');
    expect(utcDayKey(new Date('2026-12-01T00:30:00+02:00'))).toBe('2026-11-30');
  });

  it('refuse une clé mal formée ou une date qui n’existe pas', () => {
    expect(() => parseDayKey('2026-2-3')).toThrow();
    expect(() => parseDayKey('2026-02-30')).toThrow();
    expect(() => parseDayKey('hier')).toThrow();
  });

  it('numérote la semaine du lundi (1) au dimanche (7)', () => {
    // Le 30 novembre 2026 est un lundi.
    const week = Array.from({ length: 7 }, (_, i) =>
      weekdayOf(addDays('2026-11-30', i))
    );
    expect(week).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});

describe('la graine et la donne', () => {
  it('donne toujours la même donne pour la même date', () => {
    const first = createDailyDeal('2026-12-01');
    const second = createDailyDeal('2026-12-01');
    expect(second.seed).toBe(first.seed);
    expect(second.players).toEqual(first.players);
    expect(second.state).toEqual(first.state);
  });

  it('donne une donne différente pour chaque jour de l’année', () => {
    const days = Array.from({ length: 366 }, (_, i) =>
      addDays('2026-01-01', i)
    );
    const seeds = new Set(days.map((day) => dailySeed(day)));
    const deals = new Set(days.map((day) => fingerprint(createDailyDeal(day))));
    expect(seeds.size).toBe(days.length);
    expect(deals.size).toBe(days.length);
  });

  it('change toutes les donnes quand le secret change', () => {
    expect(dailySeed('2026-12-01', 'a')).not.toBe(dailySeed('2026-12-01', 'b'));
    expect(fingerprint(createDailyDeal('2026-12-01', 'a'))).not.toBe(
      fingerprint(createDailyDeal('2026-12-01', 'b'))
    );
  });

  it('distribue une vraie partie : trois sièges, cinq cartes chacun, rien de réglé d’avance', () => {
    for (let i = 0; i < 120; i++) {
      const deal = createDailyDeal(addDays('2026-01-01', i));
      expect([...deal.players].sort()).toEqual([...SEAT_IDS].sort());
      expect(deal.state.seats.every((seat) => seat.hand.length === 5)).toBe(
        true
      );
      expect(fapfapEngine.isFinished(deal.state)).toBe(false);
      expect(deal.state.config.koraEnabled).toBe(true);
    }
  });

  it('change chaque jour le joueur qui ouvre le premier pli', () => {
    const openers = Array.from(
      { length: 60 },
      (_, i) => createDailyDeal(addDays('2026-01-01', i)).players[0]
    );
    for (let i = 1; i < openers.length; i++) {
      expect(openers[i]).not.toBe(openers[i - 1]);
    }
    expect(new Set(openers)).toEqual(new Set(SEAT_IDS));
  });

  it('rejoue une partie complète à l’identique, robots compris', async () => {
    // Un mardi et un dimanche : robots moyens, puis difficiles.
    for (const day of ['2026-12-01', '2026-12-06']) {
      const first = await playThrough(createDailyDeal(day));
      const second = await playThrough(createDailyDeal(day));
      expect(fapfapEngine.isFinished(first)).toBe(true);
      expect(second).toEqual(first);
    }
  });

  it('joue les mêmes coups quand le robot difficile s’interrompt pour l’écran', async () => {
    let pauses = 0;
    const yieldToUi = () => {
      pauses++;
      return Promise.resolve();
    };
    // Deux dimanches : robots difficiles à 120 donnes.
    for (const day of ['2026-12-06', '2026-12-13']) {
      const straight = await playThrough(createDailyDeal(day));
      const sliced = await playThrough(createDailyDeal(day), yieldToUi);
      expect(sliced).toEqual(straight);
    }
    expect(pauses).toBeGreaterThan(0);
  });
});

describe('la difficulté', () => {
  it('va du lundi facile au dimanche redoutable', () => {
    const levels = Array.from({ length: 7 }, (_, i) =>
      difficultyFor(addDays('2026-11-30', i))
    );
    expect(levels.map((d) => d.tier)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(levels[0]?.ebo.level).toBe('facile');
    expect(levels[0]?.nana.level).toBe('facile');
    expect(levels[6]?.ebo.level).toBe('difficile');
    expect(levels[6]?.nana.level).toBe('difficile');
  });

  it('ne baisse jamais d’un jour à l’autre de la semaine', () => {
    const rank = { facile: 0, moyen: 1, difficile: 2 } as const;
    const strength = (day: string) => {
      const { ebo, nana } = difficultyFor(day);
      // Le niveau compte d'abord, puis la réflexion du niveau difficile.
      return [ebo, nana].reduce(
        (sum, r) =>
          sum +
          rank[r.level] * 1000 +
          (r.level === 'difficile' ? r.samples : 0),
        0
      );
    };
    const week = Array.from({ length: 7 }, (_, i) =>
      strength(addDays('2026-11-30', i))
    );
    for (let i = 1; i < week.length; i++) {
      expect(week[i]).toBeGreaterThan(week[i - 1] ?? Infinity);
    }
  });

  it('suit le jour de la semaine, quelle que soit la semaine', () => {
    expect(difficultyFor('2026-12-07')).toEqual(difficultyFor('2026-11-30'));
    expect(difficultyFor('2027-01-03')).toEqual(difficultyFor('2026-12-06'));
  });
});
