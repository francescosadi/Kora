// Le panneau « Comment jouer » s'ouvre seul à la première visite. Le fait de
// l'avoir vu est gardé dans ce navigateur ; sans stockage (navigation
// privée), il se rouvre simplement à la visite suivante.

import { useCallback, useState } from 'react';

const SEEN_KEY = 'kora.howToSeen';

function wasSeen(): boolean {
  try {
    return globalThis.localStorage?.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markSeen(): void {
  try {
    globalThis.localStorage?.setItem(SEEN_KEY, '1');
  } catch {
    // Stockage refusé : rien à garder.
  }
}

// autoOpen : ouvrir tout seul si le joueur ne l'a encore jamais vu.
export function useHowTo(autoOpen: boolean) {
  const [open, setOpen] = useState(() => autoOpen && !wasSeen());
  const show = useCallback(() => setOpen(true), []);
  const close = useCallback(() => {
    markSeen();
    setOpen(false);
  }, []);
  return { open, show, close };
}
