import { Hono } from 'hono';
import { createDailyPost } from '../core/post';

export const scheduler = new Hono();

// La tâche « daily-post » de devvit.json, chaque jour à 00:05 UTC. Si le
// post du jour existe déjà, elle ne fait rien.
scheduler.post('/daily-post', async (c) => {
  try {
    const outcome = await createDailyPost();
    console.log(
      outcome.posted
        ? `Kora: posted the deal of ${outcome.dayKey} (${outcome.postId}).`
        : `Kora: the deal of ${outcome.dayKey} was already posted.`
    );
    return c.json({ status: 'ok' }, 200);
  } catch (error) {
    console.error('Kora: the daily post failed:', error);
    return c.json({ status: 'error' }, 500);
  }
});
