// Le texte à partager en commentaire. Il dit le jour, la difficulté, l'issue
// et la série, puis une lettre par pli : gagné ou perdu. Il ne nomme jamais
// une carte, pour ne rien dévoiler à ceux qui n'ont pas encore joué.

import type { DayResult } from '../../shared/api';
import { EBO_ID, NANA_ID } from '../../shared/daily';
import { parseDayKey, type DayKey, type Weekday } from '../../shared/week';
import { formatDay, translate, type Lang } from '../i18n/core';

// Une donne se joue en cinq plis au plus.
export const SHARE_TRICKS = 5;

export type TrickMark = 'won' | 'lost' | 'none';

// Les cinq plis du joueur. Une manche finie plus tôt laisse des plis vides.
export function trickMarks(result: Pick<DayResult, 'tricks'>): TrickMark[] {
  return Array.from({ length: SHARE_TRICKS }, (_, i) => {
    const line = result.tricks[i];
    if (line === undefined) return 'none';
    return line.won ? 'won' : 'lost';
  });
}

export type ShareInput = {
  readonly dayKey: DayKey;
  readonly tier: Weekday;
  readonly result: DayResult;
  readonly streak: number;
};

function outcomeText(lang: Lang, result: DayResult): string {
  if (result.won) return translate(lang, `share.won.${result.reason}`);
  if (result.winnerId === EBO_ID || result.winnerId === NANA_ID) {
    return translate(lang, 'share.lost', {
      name: translate(lang, `players.${result.winnerId}`),
    });
  }
  return translate(lang, 'share.noWinner');
}

export function shareText(lang: Lang, input: ShareInput): string {
  const date = formatDay(lang, parseDayKey(input.dayKey), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const streak =
    input.streak === 1
      ? translate(lang, 'share.streakOne')
      : translate(lang, 'share.streakMany', { count: input.streak });
  const headline = [
    translate(lang, 'app.name'),
    date,
    translate(lang, `difficulty.${input.tier}`),
    outcomeText(lang, input.result),
    streak,
  ].join(' · ');
  const marks = trickMarks(input.result)
    .map((mark) => translate(lang, `share.marks.${mark}`))
    .join(' ');
  return [headline, marks, translate(lang, 'share.invite')].join('\n');
}
