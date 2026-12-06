// Le post du jour, publié par la tâche planifiée de 00:05 UTC (devvit.json,
// « scheduler »), et à l'installation de l'application. Un seul post par
// jour : le jour est réservé dans Redis avant de publier.

import { dailyPostTitle } from '../shared/share';
import { difficultyFor, utcDayKey, type DayKey } from '../shared/week';
import { keys, type KoraStore } from './redis';

const PENDING = 'pending';

export type DailyPostOutcome =
  | { readonly posted: true; readonly dayKey: DayKey; readonly postId: string }
  | {
      readonly posted: false;
      readonly dayKey: DayKey;
      readonly reason: 'exists';
    };

// submit reçoit le titre, publie le post et renvoie son id. S'il échoue, la
// réservation est levée : la prochaine tentative pourra publier.
export async function postDailyIfMissing(
  store: KoraStore,
  now: Date,
  submit: (title: string) => Promise<string>
): Promise<DailyPostOutcome> {
  const dayKey = utcDayKey(now);
  const reserved = await store.hSetNX(keys.posts(), dayKey, PENDING);
  if (reserved === 0) return { posted: false, dayKey, reason: 'exists' };
  try {
    const postId = await submit(
      dailyPostTitle(dayKey, difficultyFor(dayKey).tier)
    );
    await store.hSet(keys.posts(), { [dayKey]: postId });
    return { posted: true, dayKey, postId };
  } catch (error) {
    await store.hDel(keys.posts(), [dayKey]);
    throw error;
  }
}
