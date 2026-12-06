import { describe, expect, it } from 'vitest';
import {
  createDailyDeal,
  createDailyRobots,
  PLAYER_ID,
  type DayKey,
} from '../shared/daily';
import {
  fapfapEngine,
  type FapFapResult,
  type FapFapState,
} from '../shared/engine/fapfap/src/index';
import {
  acceptDay,
  finishDay,
  getLeaderboard,
  getToday,
  KoraError,
  dayStatsOf,
  saveLang,
  shareComment,
  sharePercent,
  trickPlays,
  weekDays,
} from './kora';
import { commentText } from '../shared/share';
import { keys, rankScore, valueOfScore } from './redis';
import { pointsFor, replayDay } from './replay';
import { createMemoryStore, type MemoryStore } from './testing/memoryStore';

const SECRET = 'test-secret';
// Un lundi : robots tranquilles, les tests restent rapides.
const MONDAY = '2026-11-30';
const alice = { userId: 't2_alice', username: 'alice' };
const bob = { userId: 't2_bob', username: 'bob' };

function at(dayKey: DayKey, time = '12:00:00'): Date {
  return new Date(`${dayKey}T${time}Z`);
}

// Joue la partie du jour comme le ferait un joueur : choose donne la carte
// jouée parmi les cartes permises. Renvoie ses coups et l'état final.
async function playDay(
  dayKey: DayKey,
  choose: (legal: string[]) => string = (legal) => legal[0] ?? ''
): Promise<{ moves: string[]; state: FapFapState }> {
  const deal = createDailyDeal(dayKey, SECRET);
  const robots = createDailyRobots(deal);
  let state = deal.state;
  const moves: string[] = [];
  while (!fapfapEngine.isFinished(state)) {
    const seat = state.turn === null ? undefined : state.seats[state.turn];
    if (seat === undefined) break;
    const legal = fapfapEngine.legalActions(state, seat.id);
    if (seat.id === PLAYER_ID) {
      const cardId = choose(
        legal.flatMap((a) => (a.type === 'play' ? [a.cardId] : []))
      );
      moves.push(cardId);
      state = fapfapEngine.applyAction(state, seat.id, {
        type: 'play',
        cardId,
      });
    } else {
      const robot = seat.id === 'ebo' ? robots.ebo : robots.nana;
      const action = await robot.chooseAction(
        fapfapEngine.viewFor(state, seat.id),
        legal,
        0
      );
      state = fapfapEngine.applyAction(state, seat.id, action);
    }
  }
  return { moves, state };
}

async function expectKoraError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(KoraError);
  await promise.catch((error: unknown) => {
    expect(error instanceof KoraError ? error.code : null).toBe(code);
  });
}

describe('la règle de minuit', () => {
  it('accepte le jour même à toute heure', () => {
    expect(acceptDay('2026-12-01', at('2026-12-01', '00:00:00'))).toBe(
      '2026-12-01'
    );
    expect(acceptDay('2026-12-01', at('2026-12-01', '23:59:59'))).toBe(
      '2026-12-01'
    );
  });

  it('accepte la veille pendant les 15 minutes qui suivent minuit UTC', () => {
    expect(acceptDay('2026-11-30', at('2026-12-01', '00:14:59'))).toBe(
      '2026-11-30'
    );
    expect(() => acceptDay('2026-11-30', at('2026-12-01', '00:15:00'))).toThrow(
      KoraError
    );
    expect(() => acceptDay('2026-11-29', at('2026-12-01', '00:05:00'))).toThrow(
      KoraError
    );
  });

  it('refuse le lendemain et une date mal formée', () => {
    expect(() => acceptDay('2026-12-02', at('2026-12-01'))).toThrow(KoraError);
    try {
      acceptDay('hier', at('2026-12-01'));
    } catch (error) {
      expect(error instanceof KoraError ? error.code : null).toBe(
        'invalid_day'
      );
    }
  });
});

describe('les points', () => {
  const result = (over: Partial<FapFapResult>): FapFapResult => ({
    outcome: 'win',
    players: [PLAYER_ID],
    stakeMultiplier: 1,
    winningCardIds: [],
    reason: 'last_trick',
    claim: null,
    forfeited: [],
    ...over,
  });

  it('donnent 0 pour une défaite, 1 pour une victoire, 2 pour une victoire par Kora', () => {
    expect(pointsFor(result({ players: ['ebo'] }))).toBe(0);
    expect(pointsFor(result({}))).toBe(1);
    expect(
      pointsFor(result({ reason: 'kora_start', stakeMultiplier: 2 }))
    ).toBe(2);
    expect(pointsFor(result({ reason: 'kora_end', stakeMultiplier: 2 }))).toBe(
      2
    );
    expect(
      pointsFor(
        result({ players: ['nana'], reason: 'kora_end', stakeMultiplier: 2 })
      )
    ).toBe(0);
  });

  it('se retrouvent dans le score du classement, le premier arrivé devant', () => {
    const early = rankScore(2, Date.parse('2026-12-01T08:00:00Z'));
    const late = rankScore(2, Date.parse('2026-12-01T09:00:00Z'));
    const one = rankScore(1, Date.parse('2026-12-01T07:00:00Z'));
    expect(early).toBeLessThan(late);
    expect(late).toBeLessThan(one);
    expect([
      valueOfScore(early),
      valueOfScore(one),
      valueOfScore(rankScore(0, Date.now())),
    ]).toEqual([2, 1, 0]);
  });
});

describe('POST /api/finish', () => {
  it('accepte une partie normale et calcule lui-même le bon résultat', async () => {
    const store = createMemoryStore();
    const { moves, state } = await playDay(MONDAY);
    const expected = fapfapEngine.computeResult(state);

    const response = await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves },
      SECRET,
      at(MONDAY)
    );

    expect(response.alreadyRecorded).toBe(false);
    expect(response.result.reason).toBe(expected.reason);
    expect(response.result.won).toBe(expected.players.includes(PLAYER_ID));
    expect(response.result.points).toBe(pointsFor(expected));
    expect(response.result.moves).toEqual(moves);
    expect(response.stats).toEqual({
      streak: 1,
      bestStreak: 1,
      wins: response.result.won ? 1 : 0,
      played: 1,
    });
    // Le résultat est enregistré et le joueur entre au classement du jour.
    expect(store.dumpHash(keys.results(MONDAY))[alice.userId]).toBeDefined();
    const board = await getLeaderboard(store, alice.userId, at(MONDAY));
    expect(board.today.me).toEqual({
      rank: 1,
      username: 'alice',
      score: response.result.points,
      wins: response.result.won ? 1 : 0,
    });
  });

  it('refuse un coup modifié', async () => {
    const store = createMemoryStore();
    const { moves } = await playDay(MONDAY);
    // Une carte absente du paquet de FapFap.
    const forged = ['10-spades', ...moves.slice(1)];
    await expectKoraError(
      finishDay(
        store,
        alice,
        { dayKey: MONDAY, moves: forged },
        SECRET,
        at(MONDAY)
      ),
      'illegal_move'
    );
    // Une carte d'un autre joueur, ou une carte jouée deux fois.
    const doubled = [moves[0] ?? '', moves[0] ?? '', ...moves.slice(2)];
    await expectKoraError(
      finishDay(
        store,
        alice,
        { dayKey: MONDAY, moves: doubled },
        SECRET,
        at(MONDAY)
      ),
      'illegal_move'
    );
    // Rien n'a été enregistré.
    expect(store.dumpHash(keys.results(MONDAY))).toEqual({});
  });

  it('refuse une liste incomplète ou trop longue', async () => {
    const store = createMemoryStore();
    const { moves } = await playDay(MONDAY);
    await expectKoraError(
      finishDay(
        store,
        alice,
        { dayKey: MONDAY, moves: moves.slice(0, -1) },
        SECRET,
        at(MONDAY)
      ),
      'incomplete_moves'
    );
    const replay = await replayDay(
      MONDAY,
      createDailyDeal(MONDAY, SECRET).seed,
      [...moves, moves[0] ?? '']
    );
    expect(replay.ok ? null : replay.code).toBe('extra_moves');
  });

  it('refuse une partie rejouée avec une autre graine (donne inconnue)', async () => {
    const store = createMemoryStore();
    const { moves } = await playDay(MONDAY);
    await expect(
      finishDay(
        store,
        alice,
        { dayKey: MONDAY, moves },
        'another-secret',
        at(MONDAY)
      )
    ).rejects.toBeInstanceOf(KoraError);
  });

  it('ne compte pas deux fois une deuxième soumission', async () => {
    const store = createMemoryStore();
    const { moves } = await playDay(MONDAY);
    const first = await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves },
      SECRET,
      at(MONDAY)
    );
    const second = await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves },
      SECRET,
      at(MONDAY, '13:00:00')
    );

    expect(second.alreadyRecorded).toBe(true);
    expect(second.result).toEqual(first.result);
    expect(second.stats.played).toBe(1);
    const plays = await trickPlays(store, MONDAY, 1);
    expect(Object.values(plays).reduce((a, b) => a + b, 0)).toBe(1);
  });

  it('ne garde qu’une partie quand deux envois arrivent en même temps', async () => {
    const store = createMemoryStore();
    const { moves } = await playDay(MONDAY);
    const [a, b] = await Promise.all([
      finishDay(store, alice, { dayKey: MONDAY, moves }, SECRET, at(MONDAY)),
      finishDay(store, alice, { dayKey: MONDAY, moves }, SECRET, at(MONDAY)),
    ]);
    expect([a.alreadyRecorded, b.alreadyRecorded].sort()).toEqual([
      false,
      true,
    ]);
    const today = await getToday(store, alice, SECRET, at(MONDAY));
    expect(today.stats.played).toBe(1);
  });

  it('accepte la partie de la veille juste après minuit, et la refuse après 15 minutes', async () => {
    const store = createMemoryStore();
    const { moves } = await playDay(MONDAY);
    const late = await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves },
      SECRET,
      at('2026-12-01', '00:10:00')
    );
    expect(late.result.dayKey).toBe(MONDAY);
    await expectKoraError(
      finishDay(
        store,
        bob,
        { dayKey: MONDAY, moves },
        SECRET,
        at('2026-12-01', '00:16:00')
      ),
      'day_closed'
    );
  });
});

describe('la série, les classements et les statistiques par pli', () => {
  it('compte les jours joués d’affilée et garde la meilleure série', async () => {
    const store = createMemoryStore();
    const days = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-04'];
    const streaks: number[] = [];
    for (const day of days) {
      const { moves } = await playDay(day);
      const response = await finishDay(
        store,
        alice,
        { dayKey: day, moves },
        SECRET,
        at(day)
      );
      streaks.push(response.stats.streak);
    }
    // Le 3 décembre manque : la série repart à 1.
    expect(streaks).toEqual([1, 2, 3, 1]);
    const today = await getToday(store, alice, SECRET, at('2026-12-05'));
    expect(today.stats.streak).toBe(1);
    expect(today.stats.bestStreak).toBe(3);
    expect(today.stats.played).toBe(4);
    // Deux jours sans jouer : la série affichée est rompue.
    const later = await getToday(store, alice, SECRET, at('2026-12-07'));
    expect(later.stats.streak).toBe(0);

    const board = await getLeaderboard(store, alice.userId, at('2026-12-07'));
    expect(board.streaks.me?.score).toBe(3);
  });

  it('additionne les points de la semaine, du lundi au dimanche', async () => {
    const store = createMemoryStore();
    let total = 0;
    for (const day of ['2026-11-30', '2026-12-01']) {
      const { moves } = await playDay(day);
      const response = await finishDay(
        store,
        alice,
        { dayKey: day, moves },
        SECRET,
        at(day)
      );
      total += response.result.points;
    }
    const board = await getLeaderboard(store, alice.userId, at('2026-12-01'));
    expect(board.weekKey).toBe('2026-11-30');
    expect(board.week.me?.score).toBe(total);
    // Le lundi suivant, une nouvelle semaine commence.
    const next = await getLeaderboard(store, alice.userId, at('2026-12-07'));
    expect(next.week.total).toBe(0);
  });

  it('classe à points égaux le premier qui a terminé', async () => {
    const store = createMemoryStore();
    const { moves } = await playDay(MONDAY);
    await finishDay(
      store,
      bob,
      { dayKey: MONDAY, moves },
      SECRET,
      at(MONDAY, '09:00:00')
    );
    await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves },
      SECRET,
      at(MONDAY, '10:00:00')
    );
    const board = await getLeaderboard(store, alice.userId, at(MONDAY));
    expect(board.today.top.map((entry) => entry.username)).toEqual([
      'bob',
      'alice',
    ]);
    expect(board.today.me?.rank).toBe(2);
    expect(board.today.total).toBe(2);
  });

  it('compte, pour chaque pli, combien de joueurs ont joué chaque carte', async () => {
    const store = createMemoryStore();
    const first = await playDay(MONDAY, (legal) => legal[0] ?? '');
    const last = await playDay(
      MONDAY,
      (legal) => legal[legal.length - 1] ?? ''
    );
    await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves: first.moves },
      SECRET,
      at(MONDAY)
    );
    await finishDay(
      store,
      bob,
      { dayKey: MONDAY, moves: last.moves },
      SECRET,
      at(MONDAY)
    );
    await finishDay(
      store,
      { userId: 't2_carol', username: 'carol' },
      { dayKey: MONDAY, moves: first.moves },
      SECRET,
      at(MONDAY)
    );

    const replay = await replayDay(
      MONDAY,
      createDailyDeal(MONDAY, SECRET).seed,
      first.moves
    );
    expect(replay.ok).toBe(true);
    if (!replay.ok) return;
    // Alice et Carol ont joué les mêmes cartes : chacune compte 2 à son pli.
    for (const [i, cardId] of first.moves.entries()) {
      const plays = await trickPlays(store, MONDAY, replay.tricks[i] ?? 0);
      expect(plays[cardId]).toBeGreaterThanOrEqual(2);
    }
    const firstTrick = await trickPlays(store, MONDAY, replay.tricks[0] ?? 1);
    expect(Object.values(firstTrick).reduce((a, b) => a + b, 0)).toBe(3);
  });
});

describe('GET /api/today et POST /api/lang', () => {
  it('donne la date, la difficulté et la graine, même sans compte', async () => {
    const store = createMemoryStore();
    const today = await getToday(store, null, SECRET, at('2026-12-06'));
    expect(today).toMatchObject({
      status: 'ok',
      dayKey: '2026-12-06',
      tier: 7,
      seed: createDailyDeal('2026-12-06', SECRET).seed,
      loggedIn: false,
      username: null,
      lang: null,
      result: null,
    });
  });

  it('renvoie la langue enregistrée et le résultat déjà validé', async () => {
    const store = createMemoryStore();
    await saveLang(store, alice.userId, 'fr');
    const { moves } = await playDay(MONDAY);
    const finished = await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves },
      SECRET,
      at(MONDAY)
    );
    const today = await getToday(store, alice, SECRET, at(MONDAY, '18:00:00'));
    expect(today.lang).toBe('fr');
    expect(today.username).toBe('alice');
    expect(today.result).toEqual(finished.result);
  });
});

describe('les pourcentages par pli', () => {
  it('donnent la part des joueurs qui ont joué la même carte, toi compris', () => {
    expect(sharePercent({ '8-hearts': 2, '3-clubs': 1 }, '8-hearts')).toEqual({
      percent: 67,
      players: 3,
    });
    expect(sharePercent({ '8-hearts': 2, '3-clubs': 1 }, '3-clubs')).toEqual({
      percent: 33,
      players: 3,
    });
    expect(sharePercent({}, '8-hearts')).toEqual({ percent: 0, players: 0 });
  });

  it('arrivent avec le résultat, dans /api/finish puis /api/today', async () => {
    const store = createMemoryStore();
    const first = await playDay(MONDAY, (legal) => legal[0] ?? '');
    const last = await playDay(
      MONDAY,
      (legal) => legal[legal.length - 1] ?? ''
    );
    const alone = await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves: first.moves },
      SECRET,
      at(MONDAY)
    );
    // Seule à avoir joué : 100 % à chaque pli.
    expect(alone.sameAsYou.map((s) => [s.percent, s.players])).toEqual(
      first.moves.map(() => [100, 1])
    );
    expect(alone.sameAsYou.map((s) => s.trick)).toEqual(
      alone.result.tricks.map((t) => t.number)
    );
    await finishDay(
      store,
      bob,
      { dayKey: MONDAY, moves: last.moves },
      SECRET,
      at(MONDAY)
    );
    const today = await getToday(store, alice, SECRET, at(MONDAY, '20:00:00'));
    expect(today.sameAsYou).not.toBeNull();
    for (const [i, share] of (today.sameAsYou ?? []).entries()) {
      const same = first.moves[i] === last.moves[i];
      expect(share.players).toBe(2);
      expect(share.percent).toBe(same ? 100 : 50);
    }
  });

  it('restent vides tant que la partie du jour n’est pas jouée', async () => {
    const store = createMemoryStore();
    const today = await getToday(store, alice, SECRET, at(MONDAY));
    expect(today.sameAsYou).toBeNull();
  });
});

// Un Redis qui tombe en panne une fois, au premier appel de hSetNX qui
// répond à la condition.
function crashOnce(
  store: MemoryStore,
  when: (key: string, field: string) => boolean
): MemoryStore {
  let crashed = false;
  return {
    ...store,
    hSetNX: async (key, field, value) => {
      if (!crashed && when(key, field)) {
        crashed = true;
        throw new Error('panne simulée');
      }
      return store.hSetNX(key, field, value);
    },
  };
}

function storedApplied(store: MemoryStore, userId: string): unknown {
  const raw = store.dumpHash(keys.results(MONDAY))[userId] ?? '{}';
  const value: unknown = JSON.parse(raw);
  return typeof value === 'object' && value !== null && 'applied' in value
    ? value.applied
    : undefined;
}

describe('le marqueur « applied »', () => {
  // La panne tombe juste après l'enregistrement du résultat, avant la série,
  // les classements et les statistiques.
  const afterRecord = (key: string) => key === keys.applied(MONDAY);

  it('passe à true une fois les mises à jour faites', async () => {
    const store = createMemoryStore();
    const { moves } = await playDay(MONDAY);
    await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves },
      SECRET,
      at(MONDAY)
    );
    expect(storedApplied(store, alice.userId)).toBe(true);
  });

  it('fait rattraper par /api/today les mises à jour perdues dans une panne, une seule fois', async () => {
    const memory = createMemoryStore();
    const store = crashOnce(memory, afterRecord);
    const { moves } = await playDay(MONDAY);
    await expect(
      finishDay(store, alice, { dayKey: MONDAY, moves }, SECRET, at(MONDAY))
    ).rejects.toThrow('panne simulée');

    // Le résultat est là, mais rien d'autre.
    expect(storedApplied(memory, alice.userId)).toBe(false);
    expect(memory.dumpHash(keys.user(alice.userId))).toEqual({});

    const today = await getToday(store, alice, SECRET, at(MONDAY, '12:05:00'));
    expect(today.result?.moves).toEqual(moves);
    expect(today.stats.played).toBe(1);
    expect(storedApplied(memory, alice.userId)).toBe(true);

    // Les passages suivants ne recomptent rien.
    await getToday(store, alice, SECRET, at(MONDAY, '12:06:00'));
    const again = await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves },
      SECRET,
      at(MONDAY, '12:07:00')
    );
    expect(again.alreadyRecorded).toBe(true);
    expect(again.stats.played).toBe(1);
    const points = today.result?.points ?? -1;
    expect(memory.dumpHash(keys.weekPoints(MONDAY))[alice.userId]).toBe(
      String(points)
    );
    for (const share of again.sameAsYou) expect(share.players).toBe(1);
    const board = await getLeaderboard(store, alice.userId, at(MONDAY));
    expect(board.today.me?.score).toBe(points);
    expect(board.week.me?.score).toBe(points);
    expect(board.streaks.me?.score).toBe(1);
  });

  it('fait aussi rattraper par /api/finish, même quand plusieurs rattrapages arrivent ensemble', async () => {
    const memory = createMemoryStore();
    const store = crashOnce(memory, afterRecord);
    const { moves } = await playDay(MONDAY);
    await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves },
      SECRET,
      at(MONDAY)
    ).catch(() => null);

    const [a, b, c] = await Promise.all([
      finishDay(store, alice, { dayKey: MONDAY, moves }, SECRET, at(MONDAY)),
      finishDay(store, alice, { dayKey: MONDAY, moves }, SECRET, at(MONDAY)),
      getToday(store, alice, SECRET, at(MONDAY)),
    ]);
    expect([a.alreadyRecorded, b.alreadyRecorded]).toEqual([true, true]);
    expect([a.stats.played, b.stats.played, c.stats.played]).toEqual([1, 1, 1]);
    expect(memory.dumpHash(keys.weekPoints(MONDAY))[alice.userId]).toBe(
      String(a.result.points)
    );
    const plays = await trickPlays(
      store,
      MONDAY,
      a.result.tricks[0]?.number ?? 1
    );
    expect(Object.values(plays).reduce((x, y) => x + y, 0)).toBe(1);
  });
});

describe('la semaine du joueur', () => {
  it('donne sept jours, la difficulté de chacun et le résultat des jours joués', () => {
    const played = (dayKey: DayKey, won: boolean) => ({
      dayKey,
      won,
      reason: 'last_trick' as const,
      winnerId: null,
      points: 0 as const,
      finishedAt: 0,
      moves: [],
      tricks: [],
    });
    const days = weekDays('2026-12-03', [
      played('2026-11-30', true),
      null,
      played('2026-12-02', false),
      null,
      null,
      null,
      null,
    ]);
    expect(days.map((d) => d.dayKey)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
    expect(days.map((d) => d.tier)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(days.map((d) => d.status)).toEqual([
      'won',
      'missed',
      'lost',
      'today',
      'upcoming',
      'upcoming',
      'upcoming',
    ]);
  });

  it('arrive avec le classement, d’après les parties enregistrées', async () => {
    const store = createMemoryStore();
    const { moves } = await playDay(MONDAY);
    const played = await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves },
      SECRET,
      at(MONDAY)
    );
    const board = await getLeaderboard(store, alice.userId, at('2026-12-02'));
    expect(board.myWeek.map((d) => d.status)).toEqual([
      played.result.won ? 'won' : 'lost',
      'missed',
      'today',
      'upcoming',
      'upcoming',
      'upcoming',
      'upcoming',
    ]);
    // Sans compte : aucune partie, seulement le calendrier.
    // (Les classements donnent aussi le total de victoires, pour le flair.)
    expect(board.week.me?.wins).toBe(played.result.won ? 1 : 0);
    const visitor = await getLeaderboard(store, null, at('2026-12-02'));
    expect(visitor.myWeek.map((d) => d.status)).toEqual([
      'missed',
      'missed',
      'today',
      'upcoming',
      'upcoming',
      'upcoming',
      'upcoming',
    ]);
  });
});

describe('le compteur de victoires du jour', () => {
  it('calcule la part des gagnants, sans jamais dépasser 100 %', () => {
    expect(dayStatsOf({})).toEqual({ players: 0, wins: 0, wonPercent: 0 });
    expect(dayStatsOf({ players: '3', wins: '1' })).toEqual({
      players: 3,
      wins: 1,
      wonPercent: 33,
    });
    expect(dayStatsOf({ players: '2', wins: '5' }).wonPercent).toBe(100);
  });

  it('compte chaque joueur une fois, et ses victoires, pour tous les visiteurs', async () => {
    const store = createMemoryStore();
    const first = await playDay(MONDAY, (legal) => legal[0] ?? '');
    const last = await playDay(
      MONDAY,
      (legal) => legal[legal.length - 1] ?? ''
    );
    const a = await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves: first.moves },
      SECRET,
      at(MONDAY)
    );
    const b = await finishDay(
      store,
      bob,
      { dayKey: MONDAY, moves: last.moves },
      SECRET,
      at(MONDAY)
    );
    // Une deuxième soumission ne compte pas.
    await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves: first.moves },
      SECRET,
      at(MONDAY)
    );
    const wins = [a, b].filter((r) => r.result.won).length;
    const expected = {
      players: 2,
      wins,
      wonPercent: Math.round((100 * wins) / 2),
    };
    expect(b.day).toEqual(expected);
    const visitor = await getToday(store, null, SECRET, at(MONDAY));
    expect(visitor.day).toEqual(expected);
  });

  it('est rattrapé une seule fois après une panne', async () => {
    const memory = createMemoryStore();
    const store = crashOnce(memory, (key) => key === keys.applied(MONDAY));
    const { moves } = await playDay(MONDAY);
    await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves },
      SECRET,
      at(MONDAY)
    ).catch(() => null);
    await Promise.all([
      getToday(store, alice, SECRET, at(MONDAY)),
      getToday(store, alice, SECRET, at(MONDAY)),
    ]);
    const today = await getToday(store, alice, SECRET, at(MONDAY));
    expect(today.day.players).toBe(1);
  });
});

describe('le commentaire de partage', () => {
  it('publie le texte fabriqué par le serveur, une seule fois par jour', async () => {
    const store = createMemoryStore();
    const { moves } = await playDay(MONDAY);
    const played = await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves },
      SECRET,
      at(MONDAY)
    );
    const posted: string[] = [];
    const publish = async (text: string) => {
      posted.push(text);
    };

    const first = await shareComment(
      store,
      alice,
      { dayKey: MONDAY, lang: 'fr' },
      at(MONDAY, '13:00:00'),
      publish
    );
    const second = await shareComment(
      store,
      alice,
      { dayKey: MONDAY, lang: 'en' },
      at(MONDAY, '13:01:00'),
      publish
    );
    expect(first.alreadyPosted).toBe(false);
    expect(second.alreadyPosted).toBe(true);
    expect(posted).toEqual([
      commentText('fr', {
        dayKey: MONDAY,
        tier: 1,
        result: played.result,
        streak: 1,
      }),
    ]);
    for (const cardId of moves) expect(posted[0]).not.toContain(cardId);
  });

  it('refuse sans partie enregistrée, et laisse réessayer si Reddit échoue', async () => {
    const store = createMemoryStore();
    const publish = async () => undefined;
    await expectKoraError(
      shareComment(
        store,
        alice,
        { dayKey: MONDAY, lang: 'en' },
        at(MONDAY),
        publish
      ),
      'not_played'
    );

    const { moves } = await playDay(MONDAY);
    await finishDay(
      store,
      alice,
      { dayKey: MONDAY, moves },
      SECRET,
      at(MONDAY)
    );
    await expectKoraError(
      shareComment(
        store,
        alice,
        { dayKey: MONDAY, lang: 'en' },
        at(MONDAY),
        async () => {
          throw new Error('Reddit indisponible');
        }
      ),
      'comment_failed'
    );
    const retry = await shareComment(
      store,
      alice,
      { dayKey: MONDAY, lang: 'en' },
      at(MONDAY),
      publish
    );
    expect(retry.alreadyPosted).toBe(false);
  });
});
