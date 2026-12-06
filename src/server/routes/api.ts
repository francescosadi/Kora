// Les routes du jeu. Elles lisent l'identité du joueur et le secret dans
// Devvit, puis passent la main à kora.ts.

import { context, reddit, redis, settings } from '@devvit/web/server';
import { Hono, type Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { isLang, type ErrorCode, type ErrorResponse } from '../../shared/api';
import { DEV_SEED_SECRET } from '../../shared/daily';
import {
  finishDay,
  getLeaderboard,
  getToday,
  KoraError,
  saveLang,
  shareComment,
  type Player,
} from '../kora';
import type { KoraStore } from '../redis';
import { MAX_PLAYER_MOVES } from '../replay';

// Le client Redis de Devvit, vu à travers les seules commandes de Kora.
const store: KoraStore = redis;

export const api = new Hono();

const STATUS: Readonly<Record<ErrorCode, ContentfulStatusCode>> = {
  not_logged_in: 401,
  bad_request: 400,
  invalid_day: 400,
  day_closed: 409,
  illegal_move: 422,
  incomplete_moves: 422,
  extra_moves: 422,
  not_played: 409,
  comment_failed: 502,
  server_error: 500,
};

function fail(c: Context, code: ErrorCode, message: string) {
  return c.json<ErrorResponse>(
    { status: 'error', code, message },
    STATUS[code]
  );
}

function handleError(c: Context, error: unknown) {
  if (error instanceof KoraError) return fail(c, error.code, error.message);
  console.error('Kora server error:', error);
  return fail(
    c,
    'server_error',
    'Something went wrong on the server. Please try again.'
  );
}

const NOT_LOGGED_IN =
  'Log in to Reddit to play the ranked deal of the day and keep your streak.';

async function currentPlayer(): Promise<Player | null> {
  const userId = context.userId;
  if (userId === undefined) return null;
  const username =
    context.username ?? (await reddit.getCurrentUsername()) ?? userId;
  return { userId, username };
}

// Le secret de la graine, réglé avec : npx devvit settings set seedSecret
// Le journal ne contient jamais la valeur du secret, seulement cet
// avertissement quand il manque.
async function seedSecret(): Promise<string> {
  const secret = await settings.get<string>('seedSecret');
  if (typeof secret === 'string' && secret !== '') return secret;
  console.warn('seedSecret is not set, using the development secret');
  return DEV_SEED_SECRET;
}

api.get('/today', async (c) => {
  try {
    const [player, secret] = await Promise.all([currentPlayer(), seedSecret()]);
    return c.json(await getToday(store, player, secret, new Date()));
  } catch (error) {
    return handleError(c, error);
  }
});

api.post('/finish', async (c) => {
  try {
    const player = await currentPlayer();
    if (player === null) return fail(c, 'not_logged_in', NOT_LOGGED_IN);

    const body: unknown = await c.req.json().catch(() => null);
    if (
      typeof body !== 'object' ||
      body === null ||
      !('dayKey' in body) ||
      typeof body.dayKey !== 'string' ||
      !('moves' in body) ||
      !Array.isArray(body.moves) ||
      body.moves.length > MAX_PLAYER_MOVES ||
      !body.moves.every((move: unknown) => typeof move === 'string')
    ) {
      return fail(
        c,
        'bad_request',
        'Expected { dayKey: "YYYY-MM-DD", moves: [card ids] } with at most 5 moves.'
      );
    }
    const moves: string[] = body.moves.filter(
      (move: unknown) => typeof move === 'string'
    );
    const response = await finishDay(
      store,
      player,
      { dayKey: body.dayKey, moves },
      await seedSecret(),
      new Date()
    );
    return c.json(response);
  } catch (error) {
    return handleError(c, error);
  }
});

// Le partage en commentaire, publié au nom du joueur (runAs: 'USER') sur le
// post où il joue. Le client a déjà demandé son accord avec canRunAsUser.
api.post('/comment', async (c) => {
  try {
    const player = await currentPlayer();
    if (player === null) return fail(c, 'not_logged_in', NOT_LOGGED_IN);
    const postId = context.postId;
    const body: unknown = await c.req.json().catch(() => null);
    if (
      postId === undefined ||
      typeof body !== 'object' ||
      body === null ||
      !('dayKey' in body) ||
      typeof body.dayKey !== 'string' ||
      !('lang' in body) ||
      !isLang(body.lang)
    ) {
      return fail(
        c,
        'bad_request',
        'Expected { dayKey: "YYYY-MM-DD", lang: "en" | "fr" } from a Kora post.'
      );
    }
    const response = await shareComment(
      store,
      player,
      { dayKey: body.dayKey, lang: body.lang },
      new Date(),
      async (text) => {
        await reddit.submitComment({ id: postId, text, runAs: 'USER' });
      }
    );
    return c.json(response);
  } catch (error) {
    return handleError(c, error);
  }
});

api.get('/leaderboard', async (c) => {
  try {
    return c.json(
      await getLeaderboard(store, context.userId ?? null, new Date())
    );
  } catch (error) {
    return handleError(c, error);
  }
});

api.post('/lang', async (c) => {
  try {
    const userId = context.userId;
    if (userId === undefined) return fail(c, 'not_logged_in', NOT_LOGGED_IN);
    const body: unknown = await c.req.json().catch(() => null);
    if (
      typeof body !== 'object' ||
      body === null ||
      !('lang' in body) ||
      !isLang(body.lang)
    ) {
      return fail(
        c,
        'bad_request',
        'Expected { lang: "fr" } or { lang: "en" }.'
      );
    }
    await saveLang(store, userId, body.lang);
    return c.json({ status: 'ok', lang: body.lang });
  } catch (error) {
    return handleError(c, error);
  }
});
