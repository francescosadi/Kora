import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createPost } from '../core/post';

export const menu = new Hono();

// Menu des modérateurs : « Post today's Kora deal ». Il publie à chaque
// appel, pour les essais ; le post quotidien vient de la tâche planifiée.
menu.post('/post-create', async (c) => {
  try {
    const postId = await createPost();

    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${postId}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: "Today's Kora deal could not be posted.",
      },
      400
    );
  }
});
