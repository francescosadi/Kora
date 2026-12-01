import { exitExpandedMode } from '@devvit/web/client';
import type { MouseEvent } from 'react';

// Referme la vue étendue et revient au post.
export function leaveExpandedMode(event: MouseEvent) {
  try {
    exitExpandedMode(event.nativeEvent);
  } catch {
    // Déjà dans le fil : rien à fermer.
  }
}
