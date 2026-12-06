// Les appels du client au serveur de Kora. Chaque réponse est vérifiée avant
// d'être utilisée, et une coupure réseau se distingue d'un refus du serveur.

import type {
  CommentResponse,
  ErrorCode,
  FinishResponse,
  Lang,
  LeaderboardResponse,
  TodayResponse,
} from '../shared/api';

export type ApiResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly kind: 'network' }
  | {
      readonly ok: false;
      readonly kind: 'server';
      readonly code: ErrorCode;
      readonly message: string;
    };

const ERROR_CODES: readonly ErrorCode[] = [
  'not_logged_in',
  'bad_request',
  'invalid_day',
  'day_closed',
  'illegal_move',
  'incomplete_moves',
  'extra_moves',
  'not_played',
  'comment_failed',
  'server_error',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function errorCodeOf(value: unknown): ErrorCode {
  return ERROR_CODES.find((code) => code === value) ?? 'server_error';
}

function isTodayResponse(value: unknown): value is TodayResponse {
  return (
    isRecord(value) &&
    value.status === 'ok' &&
    typeof value.dayKey === 'string' &&
    typeof value.seed === 'string' &&
    typeof value.tier === 'number' &&
    typeof value.loggedIn === 'boolean' &&
    (value.result === null || isRecord(value.result)) &&
    isRecord(value.stats) &&
    isRecord(value.day)
  );
}

function isFinishResponse(value: unknown): value is FinishResponse {
  return (
    isRecord(value) &&
    value.status === 'ok' &&
    typeof value.alreadyRecorded === 'boolean' &&
    isRecord(value.result) &&
    isRecord(value.stats) &&
    isRecord(value.day)
  );
}

function isCommentResponse(value: unknown): value is CommentResponse {
  return (
    isRecord(value) &&
    value.status === 'ok' &&
    typeof value.alreadyPosted === 'boolean'
  );
}

export function postComment(
  dayKey: string,
  lang: Lang
): Promise<ApiResult<CommentResponse>> {
  return call('/api/comment', isCommentResponse, postJson({ dayKey, lang }));
}

function isBoard(value: unknown): boolean {
  return (
    isRecord(value) &&
    Array.isArray(value.top) &&
    (value.me === null || isRecord(value.me)) &&
    typeof value.total === 'number'
  );
}

function isLeaderboardResponse(value: unknown): value is LeaderboardResponse {
  return (
    isRecord(value) &&
    value.status === 'ok' &&
    typeof value.dayKey === 'string' &&
    isBoard(value.today) &&
    isBoard(value.week) &&
    isBoard(value.streaks) &&
    Array.isArray(value.myWeek)
  );
}

async function call<T>(
  path: string,
  guard: (value: unknown) => value is T,
  init?: RequestInit
): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    return { ok: false, kind: 'network' };
  }
  const body: unknown = await response.json().catch(() => null);
  if (response.ok && guard(body)) return { ok: true, data: body };
  if (isRecord(body) && body.status === 'error') {
    return {
      ok: false,
      kind: 'server',
      code: errorCodeOf(body.code),
      message: typeof body.message === 'string' ? body.message : '',
    };
  }
  // Une passerelle qui répond 502 ou une page d'erreur : on peut réessayer.
  return response.status >= 500 || response.status === 0
    ? { ok: false, kind: 'network' }
    : {
        ok: false,
        kind: 'server',
        code: 'server_error',
        message: `HTTP ${response.status}`,
      };
}

function postJson(body: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export function fetchToday(): Promise<ApiResult<TodayResponse>> {
  return call('/api/today', isTodayResponse);
}

export function postFinish(
  dayKey: string,
  moves: readonly string[]
): Promise<ApiResult<FinishResponse>> {
  return call('/api/finish', isFinishResponse, postJson({ dayKey, moves }));
}

export function fetchLeaderboard(): Promise<ApiResult<LeaderboardResponse>> {
  return call('/api/leaderboard', isLeaderboardResponse);
}

export async function postLang(lang: Lang): Promise<void> {
  // Sans compte ou sans réseau, le choix reste valable pour cette visite.
  await call(
    '/api/lang',
    (value): value is unknown => isRecord(value),
    postJson({ lang })
  );
}
