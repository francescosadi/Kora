import { redis, reddit } from '@devvit/web/server';
import { dailyPostTitle } from '../../shared/share';
import { difficultyFor, utcDayKey } from '../../shared/week';
import { postDailyIfMissing } from '../dailyPost';
import type { KoraStore } from '../redis';

const store: KoraStore = redis;

// Publie un post de Kora dans le subreddit où l'application est installée.
// Le titre reste en anglais : il est lu dans le fil, par tout le monde.
async function submitKoraPost(title: string): Promise<string> {
  const post = await reddit.submitCustomPost({ title });
  return post.id;
}

// Le menu des modérateurs, pour les essais : publie à chaque appel.
export async function createPost(): Promise<string> {
  const dayKey = utcDayKey(new Date());
  return submitKoraPost(dailyPostTitle(dayKey, difficultyFor(dayKey).tier));
}

// La tâche planifiée et l'installation : un seul post par jour.
export function createDailyPost() {
  return postDailyIfMissing(store, new Date(), submitKoraPost);
}
