// La logique du serveur de Kora, sans Devvit : les routes (routes/api.ts) lui
// passent le Redis, l'identité du joueur, le secret et l'heure. Les tests lui
// passent un Redis en mémoire et l'heure de leur choix.

import type {
  Board,
  DayResult,
  ErrorCode,
  FinishResponse,
  Lang,
  LeaderboardEntry,
  LeaderboardResponse,
  PlayerStats,
  TodayResponse,
} from '../shared/api';
import { isLang } from '../shared/api';
import { dailySeed, PLAYER_ID } from '../shared/daily';
import {
  addDays,
  difficultyFor,
  parseDayKey,
  utcDayKey,
  weekKeyOf,
  type DayKey,
} from '../shared/week';
import { keys, rankScore, valueOfScore, type KoraStore } from './redis';
import { pointsFor, replayDay } from './replay';

// Une partie commencée avant minuit UTC reste classable 15 minutes après.
export const MIDNIGHT_GRACE_MS = 15 * 60 * 1000;

const BOARD_SIZE = 10;

export class KoraError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string
  ) {
    super(message);
  }
}

export type Player = {
  readonly userId: string;
  readonly username: string;
};

// ---------- La date ----------

// Le jour qu'on peut classer à cet instant : aujourd'hui, ou hier pendant le
// quart d'heure qui suit minuit UTC.
export function acceptDay(dayKey: string, now: Date): DayKey {
  try {
    parseDayKey(dayKey);
  } catch {
    throw new KoraError(
      'invalid_day',
      `"${dayKey}" is not a valid day (expected YYYY-MM-DD).`
    );
  }
  const today = utcDayKey(now);
  if (dayKey === today) return dayKey;
  const sinceMidnight = now.getTime() - parseDayKey(today).getTime();
  if (dayKey === addDays(today, -1) && sinceMidnight < MIDNIGHT_GRACE_MS)
    return dayKey;
  throw new KoraError(
    'day_closed',
    `The deal of ${dayKey} can no longer be ranked: today is ${today} (UTC).`
  );
}

// ---------- Le joueur ----------

type UserRecord = {
  lang: Lang | null;
  lastDay: DayKey | null;
  streak: number;
  bestStreak: number;
  wins: number;
  played: number;
};

function count(value: string | undefined): number {
  const n = Number(value ?? '0');
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

async function readUser(store: KoraStore, userId: string): Promise<UserRecord> {
  const raw = await store.hGetAll(keys.user(userId));
  return {
    lang: isLang(raw.lang) ? raw.lang : null,
    lastDay:
      typeof raw.lastDay === 'string' && raw.lastDay !== ''
        ? raw.lastDay
        : null,
    streak: count(raw.streak),
    bestStreak: count(raw.bestStreak),
    wins: count(raw.wins),
    played: count(raw.played),
  };
}

// La série affichée : elle tient tant que le dernier jour joué est
// aujourd'hui ou hier. Au-delà, elle est rompue.
function statsOf(user: UserRecord, today: DayKey): PlayerStats {
  const alive = user.lastDay === today || user.lastDay === addDays(today, -1);
  return {
    streak: alive ? user.streak : 0,
    bestStreak: user.bestStreak,
    wins: user.wins,
    played: user.played,
  };
}

function parseResult(raw: string | undefined): DayResult | null {
  if (raw === undefined) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return isDayResult(value) ? value : null;
  } catch {
    return null;
  }
}

function isDayResult(value: unknown): value is DayResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    'dayKey' in value &&
    typeof value.dayKey === 'string' &&
    'won' in value &&
    typeof value.won === 'boolean' &&
    'points' in value &&
    (value.points === 0 || value.points === 1 || value.points === 2) &&
    'finishedAt' in value &&
    typeof value.finishedAt === 'number' &&
    'moves' in value &&
    Array.isArray(value.moves)
  );
}

// ---------- GET /api/today ----------

export async function getToday(
  store: KoraStore,
  player: Player | null,
  secret: string,
  now: Date
): Promise<TodayResponse> {
  const dayKey = utcDayKey(now);
  const base = {
    status: 'ok' as const,
    dayKey,
    tier: difficultyFor(dayKey).tier,
    seed: dailySeed(dayKey, secret),
  };
  if (player === null) {
    return {
      ...base,
      loggedIn: false,
      username: null,
      lang: null,
      result: null,
      stats: { streak: 0, bestStreak: 0, wins: 0, played: 0 },
    };
  }
  const [user, rawResult] = await Promise.all([
    readUser(store, player.userId),
    store.hGet(keys.results(dayKey), player.userId),
    store.hSet(keys.names(), { [player.userId]: player.username }),
  ]);
  return {
    ...base,
    loggedIn: true,
    username: player.username,
    lang: user.lang,
    result: parseResult(rawResult),
    stats: statsOf(user, dayKey),
  };
}

// ---------- POST /api/finish ----------

export async function finishDay(
  store: KoraStore,
  player: Player,
  request: { readonly dayKey: string; readonly moves: readonly string[] },
  secret: string,
  now: Date
): Promise<FinishResponse> {
  const dayKey = acceptDay(request.dayKey, now);
  const resultsKey = keys.results(dayKey);

  const already = async (): Promise<FinishResponse | null> => {
    const existing = parseResult(await store.hGet(resultsKey, player.userId));
    if (existing === null) return null;
    const user = await readUser(store, player.userId);
    return {
      status: 'ok',
      alreadyRecorded: true,
      result: existing,
      stats: statsOf(user, utcDayKey(now)),
    };
  };

  // Une deuxième soumission renvoie le résultat déjà enregistré, sans rejouer.
  const first = await already();
  if (first !== null) return first;

  const replay = await replayDay(
    dayKey,
    dailySeed(dayKey, secret),
    request.moves
  );
  if (!replay.ok) throw new KoraError(replay.code, replay.message);

  const finishedAt = now.getTime();
  const result: DayResult = {
    dayKey,
    won:
      replay.result.outcome === 'win' &&
      replay.result.players.includes(PLAYER_ID),
    reason: replay.result.reason,
    winnerId: replay.result.players[0] ?? null,
    points: pointsFor(replay.result),
    finishedAt,
    moves: [...request.moves],
  };

  // L'écriture qui compte : une seule partie classée par joueur et par jour.
  // hSetNX est atomique ; si deux envois arrivent ensemble, un seul passe.
  const claimed = await store.hSetNX(
    resultsKey,
    player.userId,
    JSON.stringify(result)
  );
  if (claimed === 0) {
    const second = await already();
    if (second !== null) return second;
    throw new KoraError('server_error', 'The result could not be recorded.');
  }

  // La suite ne s'exécute qu'une fois par joueur et par jour.
  const user = await readUser(store, player.userId);
  const updated = { ...user };
  // Une partie de la veille envoyée après celle du jour (deux onglets) compte
  // pour les points, mais ne touche pas à la série.
  if (user.lastDay === null || user.lastDay < dayKey) {
    updated.streak = user.lastDay === addDays(dayKey, -1) ? user.streak + 1 : 1;
    updated.lastDay = dayKey;
  }
  updated.bestStreak = Math.max(user.bestStreak, updated.streak);
  updated.wins = user.wins + (result.won ? 1 : 0);
  updated.played = user.played + 1;

  const week = weekKeyOf(dayKey);
  const weekTotal = await store.hIncrBy(
    keys.weekPoints(week),
    player.userId,
    result.points
  );

  await Promise.all([
    store.hSet(keys.user(player.userId), {
      lastDay: updated.lastDay ?? '',
      streak: String(updated.streak),
      bestStreak: String(updated.bestStreak),
      wins: String(updated.wins),
      played: String(updated.played),
    }),
    store.hSet(keys.names(), { [player.userId]: player.username }),
    store.zAdd(keys.dayBoard(dayKey), {
      member: player.userId,
      score: rankScore(result.points, finishedAt),
    }),
    store.zAdd(keys.weekBoard(week), {
      member: player.userId,
      score: rankScore(weekTotal, finishedAt),
    }),
    updated.bestStreak > user.bestStreak
      ? store.zAdd(keys.streakBoard(), {
          member: player.userId,
          score: rankScore(updated.bestStreak, finishedAt),
        })
      : Promise.resolve(0),
    // Pour chaque pli, la carte jouée par le joueur.
    ...request.moves.map((cardId, i) =>
      store.hIncrBy(
        keys.trickPlays(dayKey, replay.tricks[i] ?? i + 1),
        cardId,
        1
      )
    ),
  ]);

  return {
    status: 'ok',
    alreadyRecorded: false,
    result,
    stats: statsOf(updated, utcDayKey(now)),
  };
}

// ---------- GET /api/leaderboard ----------

async function readBoard(
  store: KoraStore,
  key: string,
  userId: string | null
): Promise<Board> {
  const [top, total, myRank, myScore] = await Promise.all([
    store.zRange(key, 0, BOARD_SIZE - 1, { by: 'rank' }),
    store.zCard(key),
    userId === null ? Promise.resolve(undefined) : store.zRank(key, userId),
    userId === null ? Promise.resolve(undefined) : store.zScore(key, userId),
  ]);
  const ids = [
    ...top.map((entry) => entry.member),
    ...(userId === null ? [] : [userId]),
  ];
  const names = ids.length === 0 ? [] : await store.hMGet(keys.names(), ids);
  const nameOf = (i: number) => names[i] ?? 'unknown';
  const entries: LeaderboardEntry[] = top.map((entry, i) => ({
    rank: i + 1,
    username: nameOf(i),
    score: valueOfScore(entry.score),
  }));
  const me: LeaderboardEntry | null =
    myRank === undefined || myScore === undefined
      ? null
      : {
          rank: myRank + 1,
          username: nameOf(top.length),
          score: valueOfScore(myScore),
        };
  return { top: entries, me, total };
}

export async function getLeaderboard(
  store: KoraStore,
  userId: string | null,
  now: Date
): Promise<LeaderboardResponse> {
  const dayKey = utcDayKey(now);
  const weekKey = weekKeyOf(dayKey);
  const [today, week, streaks] = await Promise.all([
    readBoard(store, keys.dayBoard(dayKey), userId),
    readBoard(store, keys.weekBoard(weekKey), userId),
    readBoard(store, keys.streakBoard(), userId),
  ]);
  return { status: 'ok', dayKey, weekKey, today, week, streaks };
}

// ---------- POST /api/lang ----------

export async function saveLang(
  store: KoraStore,
  userId: string,
  lang: Lang
): Promise<void> {
  await store.hSet(keys.user(userId), { lang });
}

// ---------- Statistiques par pli ----------

// Combien de joueurs ont joué chaque carte au pli donné.
export async function trickPlays(
  store: KoraStore,
  dayKey: DayKey,
  trick: number
): Promise<Record<string, number>> {
  const raw = await store.hGetAll(keys.trickPlays(dayKey, trick));
  return Object.fromEntries(
    Object.entries(raw).map(([card, n]) => [card, count(n)])
  );
}
