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
  saveLang,
  trickPlays,
} from './kora';
import { keys, rankScore, valueOfScore } from './redis';
import { pointsFor, replayDay } from './replay';
import { createMemoryStore } from './testing/memoryStore';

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
