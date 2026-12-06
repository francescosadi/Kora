import { describe, expect, it } from 'vitest';
import type { FinishResponse } from '../../shared/api';
import type { ApiResult } from '../api';
import { createSubmitter } from './submission';

const done: FinishResponse = {
  status: 'ok',
  alreadyRecorded: false,
  result: {
    dayKey: '2026-12-01',
    won: true,
    reason: 'last_trick',
    winnerId: 'player',
    points: 1,
    finishedAt: 0,
    moves: [],
    tricks: [],
  },
  sameAsYou: [],
  day: { players: 1, wins: 1, wonPercent: 100 },
  stats: { streak: 1, bestStreak: 1, wins: 1, played: 1 },
};

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('l’envoi de la partie', () => {
  it('garde la partie quand le réseau coupe, et la renvoie au deuxième essai', async () => {
    const answers: ApiResult<FinishResponse>[] = [
      { ok: false, kind: 'network' },
      { ok: true, data: done },
    ];
    let calls = 0;
    const submitter = createSubmitter(async () => {
      const answer = answers[calls] ?? answers[answers.length - 1];
      calls++;
      if (answer === undefined) throw new Error('no answer');
      return answer;
    });

    submitter.submit();
    expect(submitter.getSnapshot().kind).toBe('sending');
    await flush();
    expect(submitter.getSnapshot().kind).toBe('offline');

    submitter.submit();
    await flush();
    expect(submitter.getSnapshot()).toEqual({ kind: 'done', response: done });
    expect(calls).toBe(2);
  });

  it('n’envoie qu’une fois, même appelé deux fois de suite', async () => {
    let calls = 0;
    const submitter = createSubmitter(async () => {
      calls++;
      return { ok: true, data: done };
    });
    submitter.submit();
    submitter.submit();
    await flush();
    submitter.submit();
    expect(calls).toBe(1);
  });

  it('ne renvoie pas une partie refusée par le serveur', async () => {
    let calls = 0;
    const submitter = createSubmitter(async () => {
      calls++;
      return {
        ok: false,
        kind: 'server',
        code: 'not_logged_in',
        message: 'Log in',
      };
    });
    submitter.submit();
    await flush();
    submitter.submit();
    expect(submitter.getSnapshot().kind).toBe('rejected');
    expect(calls).toBe(1);
  });
});
