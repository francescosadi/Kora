import { Hono } from 'hono';
import type { OnAppInstallRequest, TriggerResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createDailyPost } from '../core/post';

export const triggers = new Hono();

// À l'installation, le post du jour paraît tout de suite ; la tâche planifiée
// prend le relais le lendemain à 00:05 UTC.
triggers.post('/on-app-install', async (c) => {
  try {
    const outcome = await createDailyPost();
    const input = await c.req.json<OnAppInstallRequest>();

    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: outcome.posted
          ? `Post created in subreddit ${context.subredditName} with id ${outcome.postId} (trigger: ${input.type})`
          : `The post of ${outcome.dayKey} already exists (trigger: ${input.type})`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<TriggerResponse>(
      {
        status: 'error',
        message: 'Failed to create post',
      },
      400
    );
  }
});
