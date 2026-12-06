// La logique du serveur de Kora, sans Devvit : les routes (routes/api.ts) lui
// passent le Redis, l'identité du joueur, le secret et l'heure. Les tests lui
// passent un Redis en mémoire et l'heure de leur choix.

import type {
  Board,
  CommentResponse,
  DayResult,
  DayStats,
  ErrorCode,
  FinishResponse,
  Lang,
  LeaderboardEntry,
  LeaderboardResponse,
  PlayerStats,
  TodayResponse,
  TrickLine,
  TrickShare,
  WeekDay,
} from '../shared/api';
import { isLang } from '../shared/api';
import { dailySeed, PLAYER_ID } from '../shared/daily';
import { commentText } from '../shared/share';
import type { FapFapReason } from '../shared/engine/fapfap/src/index';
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

function count(value: string | null | undefined): number {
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

// ---------- Le résultat enregistré ----------

// Ce que contient Redis : le résultat, et « applied », qui passe à true une
// fois la série, les classements et les statistiques mis à jour.
type StoredResult = {
  readonly result: DayResult;
  readonly applied: boolean;
};

const REASONS: readonly FapFapReason[] = [
  'claim',
  'reboxe',
  'kora_start',
  'kora_end',
  'last_trick',
  'cancelled',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function trickLineOf(value: unknown): TrickLine[] {
  if (
    isRecord(value) &&
    typeof value.number === 'number' &&
    typeof value.won === 'boolean'
  ) {
    return [{ number: value.number, won: value.won }];
  }
  return [];
}

function parseStored(raw: string | undefined): StoredResult | null {
  if (raw === undefined) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(value)) return null;
  const { dayKey, won, reason, winnerId, points, finishedAt, moves, tricks } =
    value;
  const knownReason = REASONS.find((r) => r === reason);
  if (
    typeof dayKey !== 'string' ||
    typeof won !== 'boolean' ||
    knownReason === undefined ||
    !(points === 0 || points === 1 || points === 2) ||
    typeof finishedAt !== 'number' ||
    !Array.isArray(moves)
  ) {
    return null;
  }
  return {
    result: {
      dayKey,
      won,
      reason: knownReason,
      winnerId: typeof winnerId === 'string' ? winnerId : null,
      points,
      finishedAt,
      moves: moves.filter((m: unknown) => typeof m === 'string'),
      tricks: Array.isArray(tricks) ? tricks.flatMap(trickLineOf) : [],
    },
    // Les parties enregistrées avant l'arrivée du marqueur étaient complètes.
    applied: value.applied !== false,
  };
}

function storedJson(result: DayResult, applied: boolean): string {
  return JSON.stringify({ ...result, applied });
}

// ---------- Les mises à jour qui suivent l'enregistrement ----------
//
// Le résultat est d'abord écrit avec applied à false, puis viennent la série,
// les classements et les statistiques, et enfin applied passe à true. Si le
// serveur tombe entre les deux, /api/today et /api/finish relancent ces
// mises à jour.
//
// Elles peuvent donc tourner plusieurs fois, parfois en même temps. Les
// écritures absolues (zAdd d'un score calculé, hSet d'un pseudo) ne craignent
// rien. Les quatre écritures qui ajoutent (fiche du joueur, points de la
// semaine, cartes par pli, compteur du jour) passent chacune par un marqueur
// posé avec hSetNX :
// seul le premier qui le pose les fait. Si le serveur tombe juste après le
// marqueur, cette étape est perdue, mais rien n'est jamais compté deux fois.

async function once(
  store: KoraStore,
  dayKey: DayKey,
  userId: string,
  step: 'user' | 'week' | 'tricks' | 'day'
): Promise<boolean> {
  return (
    (await store.hSetNX(keys.applied(dayKey), `${userId}:${step}`, '1')) === 1
  );
}

async function applyResult(
  store: KoraStore,
  player: Player,
  result: DayResult
): Promise<void> {
  const { dayKey, finishedAt } = result;
  const week = weekKeyOf(dayKey);

  if (await once(store, dayKey, player.userId, 'user')) {
    const user = await readUser(store, player.userId);
    const updated = { ...user };
    // Une partie de la veille enregistrée après celle du jour (deux onglets)
    // compte pour les points, mais ne touche pas à la série.
    if (user.lastDay === null || user.lastDay < dayKey) {
      updated.streak =
        user.lastDay === addDays(dayKey, -1) ? user.streak + 1 : 1;
      updated.lastDay = dayKey;
    }
    updated.bestStreak = Math.max(user.bestStreak, updated.streak);
    updated.wins = user.wins + (result.won ? 1 : 0);
    updated.played = user.played + 1;
    await store.hSet(keys.user(player.userId), {
      lastDay: updated.lastDay ?? '',
      streak: String(updated.streak),
      bestStreak: String(updated.bestStreak),
      wins: String(updated.wins),
      played: String(updated.played),
    });
  }

  if (await once(store, dayKey, player.userId, 'week')) {
    await store.hIncrBy(keys.weekPoints(week), player.userId, result.points);
  }

  if (await once(store, dayKey, player.userId, 'tricks')) {
    await Promise.all(
      result.moves.map((cardId, i) =>
        store.hIncrBy(
          keys.trickPlays(dayKey, result.tricks[i]?.number ?? i + 1),
          cardId,
          1
        )
      )
    );
  }

  if (await once(store, dayKey, player.userId, 'day')) {
    await Promise.all([
      store.hIncrBy(keys.dayStats(dayKey), 'players', 1),
      result.won
        ? store.hIncrBy(keys.dayStats(dayKey), 'wins', 1)
        : Promise.resolve(0),
    ]);
  }

  // Les écritures absolues, rejouables à volonté.
  const [weekTotal, user, streakScore] = await Promise.all([
    store.hGet(keys.weekPoints(week), player.userId),
    readUser(store, player.userId),
    store.zScore(keys.streakBoard(), player.userId),
  ]);
  const boardedStreak =
    streakScore === undefined ? 0 : valueOfScore(streakScore);
  await Promise.all([
    store.hSet(keys.names(), { [player.userId]: player.username }),
    store.zAdd(keys.dayBoard(dayKey), {
      member: player.userId,
      score: rankScore(result.points, finishedAt),
    }),
    store.zAdd(keys.weekBoard(week), {
      member: player.userId,
      score: rankScore(count(weekTotal), finishedAt),
    }),
    user.bestStreak > boardedStreak
      ? store.zAdd(keys.streakBoard(), {
          member: player.userId,
          score: rankScore(user.bestStreak, finishedAt),
        })
      : Promise.resolve(0),
  ]);

  await store.hSet(keys.results(dayKey), {
    [player.userId]: storedJson(result, true),
  });
}

// Lit le résultat du joueur pour ce jour et termine les mises à jour s'il en
// manque.
async function readResult(
  store: KoraStore,
  player: Player,
  dayKey: DayKey
): Promise<DayResult | null> {
  const stored = parseStored(
    await store.hGet(keys.results(dayKey), player.userId)
  );
  if (stored === null) return null;
  if (!stored.applied) await applyResult(store, player, stored.result);
  return stored.result;
}

// ---------- Les statistiques par pli ----------

// La part des joueurs qui ont joué cette carte, parmi tous ceux qui ont joué
// ce pli.
export function sharePercent(
  plays: Readonly<Record<string, number>>,
  cardId: string
): { readonly percent: number; readonly players: number } {
  const players = Object.values(plays).reduce((sum, n) => sum + n, 0);
  const same = plays[cardId] ?? 0;
  return {
    percent: players === 0 ? 0 : Math.round((100 * same) / players),
    players,
  };
}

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

async function sameAsYou(
  store: KoraStore,
  result: DayResult
): Promise<TrickShare[]> {
  return Promise.all(
    result.moves.map(async (cardId, i) => {
      const trick = result.tricks[i]?.number ?? i + 1;
      const plays = await trickPlays(store, result.dayKey, trick);
      return { trick, ...sharePercent(plays, cardId) };
    })
  );
}

// ---------- Les chiffres du jour ----------

export function dayStatsOf(raw: Readonly<Record<string, string>>): DayStats {
  const players = count(raw.players);
  const wins = Math.min(count(raw.wins), players);
  return {
    players,
    wins,
    wonPercent: players === 0 ? 0 : Math.round((100 * wins) / players),
  };
}

export async function readDayStats(
  store: KoraStore,
  dayKey: DayKey
): Promise<DayStats> {
  return dayStatsOf(await store.hGetAll(keys.dayStats(dayKey)));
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
      sameAsYou: null,
      stats: { streak: 0, bestStreak: 0, wins: 0, played: 0 },
      day: await readDayStats(store, dayKey),
    };
  }
  const [result] = await Promise.all([
    readResult(store, player, dayKey),
    store.hSet(keys.names(), { [player.userId]: player.username }),
  ]);
  const [user, shares, day] = await Promise.all([
    readUser(store, player.userId),
    result === null ? Promise.resolve(null) : sameAsYou(store, result),
    readDayStats(store, dayKey),
  ]);
  return {
    ...base,
    loggedIn: true,
    username: player.username,
    lang: user.lang,
    result,
    sameAsYou: shares,
    stats: statsOf(user, dayKey),
    day,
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

  const respond = async (
    result: DayResult,
    alreadyRecorded: boolean
  ): Promise<FinishResponse> => {
    const [user, shares, day] = await Promise.all([
      readUser(store, player.userId),
      sameAsYou(store, result),
      readDayStats(store, result.dayKey),
    ]);
    return {
      status: 'ok',
      alreadyRecorded,
      result,
      sameAsYou: shares,
      stats: statsOf(user, utcDayKey(now)),
      day,
    };
  };

  // Une deuxième soumission renvoie le résultat déjà enregistré, sans rejouer.
  const existing = await readResult(store, player, dayKey);
  if (existing !== null) return respond(existing, true);

  const replay = await replayDay(
    dayKey,
    dailySeed(dayKey, secret),
    request.moves
  );
  if (!replay.ok) throw new KoraError(replay.code, replay.message);

  const result: DayResult = {
    dayKey,
    won:
      replay.result.outcome === 'win' &&
      replay.result.players.includes(PLAYER_ID),
    reason: replay.result.reason,
    winnerId: replay.result.players[0] ?? null,
    points: pointsFor(replay.result),
    finishedAt: now.getTime(),
    moves: [...request.moves],
    tricks: replay.tricks.map((number) => ({
      number,
      won:
        replay.state.tricks.find((trick) => trick.number === number)
          ?.winnerId === PLAYER_ID,
    })),
  };

  // L'écriture qui compte : une seule partie classée par joueur et par jour.
  // hSetNX est atomique ; si deux envois arrivent ensemble, un seul passe.
  const claimed = await store.hSetNX(
    keys.results(dayKey),
    player.userId,
    storedJson(result, false)
  );
  if (claimed === 0) {
    const second = await readResult(store, player, dayKey);
    if (second !== null) return respond(second, true);
    throw new KoraError('server_error', 'The result could not be recorded.');
  }

  await applyResult(store, player, result);
  return respond(result, false);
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
  const [names, wins] =
    ids.length === 0
      ? [[], []]
      : await Promise.all([
          store.hMGet(keys.names(), ids),
          // Le total de victoires de chacun, pour son flair.
          Promise.all(ids.map((id) => store.hGet(keys.user(id), 'wins'))),
        ]);
  const nameOf = (i: number) => names[i] ?? 'unknown';
  const winsOf = (i: number) => count(wins[i]);
  const entries: LeaderboardEntry[] = top.map((entry, i) => ({
    rank: i + 1,
    username: nameOf(i),
    score: valueOfScore(entry.score),
    wins: winsOf(i),
  }));
  const me: LeaderboardEntry | null =
    myRank === undefined || myScore === undefined
      ? null
      : {
          rank: myRank + 1,
          username: nameOf(top.length),
          score: valueOfScore(myScore),
          wins: winsOf(top.length),
        };
  return { top: entries, me, total };
}

// Les sept jours de la semaine du joueur, du lundi au dimanche.
export function weekDays(
  today: DayKey,
  results: readonly (DayResult | null)[]
): WeekDay[] {
  const monday = weekKeyOf(today);
  return Array.from({ length: 7 }, (_, i) => {
    const dayKey = addDays(monday, i);
    const result = results[i] ?? null;
    return {
      dayKey,
      tier: difficultyFor(dayKey).tier,
      status:
        result !== null
          ? result.won
            ? 'won'
            : 'lost'
          : dayKey === today
            ? 'today'
            : dayKey < today
              ? 'missed'
              : 'upcoming',
    };
  });
}

async function myWeek(
  store: KoraStore,
  userId: string | null,
  today: DayKey
): Promise<WeekDay[]> {
  const monday = weekKeyOf(today);
  const results = await Promise.all(
    Array.from({ length: 7 }, async (_, i) => {
      const dayKey = addDays(monday, i);
      if (userId === null || dayKey > today) return null;
      return (
        parseStored(await store.hGet(keys.results(dayKey), userId))?.result ??
        null
      );
    })
  );
  return weekDays(today, results);
}

export async function getLeaderboard(
  store: KoraStore,
  userId: string | null,
  now: Date
): Promise<LeaderboardResponse> {
  const dayKey = utcDayKey(now);
  const weekKey = weekKeyOf(dayKey);
  const [today, week, streaks, days] = await Promise.all([
    readBoard(store, keys.dayBoard(dayKey), userId),
    readBoard(store, keys.weekBoard(weekKey), userId),
    readBoard(store, keys.streakBoard(), userId),
    myWeek(store, userId, dayKey),
  ]);
  return {
    status: 'ok',
    dayKey,
    weekKey,
    today,
    week,
    streaks,
    myWeek: days,
  };
}

// ---------- POST /api/comment ----------

// Publie le partage du joueur en commentaire, une seule fois par jour. Le
// texte vient du résultat enregistré, jamais du client : on ne peut rien y
// glisser. publish reçoit le texte et le publie sur Reddit ; s'il échoue, le
// joueur peut réessayer.
export async function shareComment(
  store: KoraStore,
  player: Player,
  request: { readonly dayKey: string; readonly lang: Lang },
  now: Date,
  publish: (text: string) => Promise<void>
): Promise<CommentResponse> {
  const dayKey = acceptDay(request.dayKey, now);
  const result = await readResult(store, player, dayKey);
  if (result === null) {
    throw new KoraError(
      'not_played',
      'Play the deal of the day before sharing your result.'
    );
  }
  const claimed = await store.hSetNX(keys.comments(dayKey), player.userId, '1');
  if (claimed === 0) return { status: 'ok', alreadyPosted: true };

  const user = await readUser(store, player.userId);
  const text = commentText(request.lang, {
    dayKey,
    tier: difficultyFor(dayKey).tier,
    result,
    streak: statsOf(user, dayKey).streak,
  });
  try {
    await publish(text);
  } catch (error) {
    await store.hDel(keys.comments(dayKey), [player.userId]);
    console.error('Kora comment error:', error);
    throw new KoraError(
      'comment_failed',
      'Reddit could not post the comment. Please try again.'
    );
  }
  return { status: 'ok', alreadyPosted: false };
}

// ---------- POST /api/lang ----------

export async function saveLang(
  store: KoraStore,
  userId: string,
  lang: Lang
): Promise<void> {
  await store.hSet(keys.user(userId), { lang });
}
