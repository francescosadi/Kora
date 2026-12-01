// L'envoi de la partie au serveur. La liste des coups reste dans le
// contrôleur de partie : si le réseau coupe, on peut renvoyer la même.

import type { ErrorCode, FinishResponse } from '../../shared/api';
import type { ApiResult } from '../api';

export type SubmitState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'sending' }
  | { readonly kind: 'done'; readonly response: FinishResponse }
  // Réseau coupé : la partie est gardée, on peut réessayer.
  | { readonly kind: 'offline' }
  // Le serveur a répondu non.
  | {
      readonly kind: 'rejected';
      readonly code: ErrorCode;
      readonly message: string;
    };

export type Submitter = {
  readonly subscribe: (listener: () => void) => () => void;
  readonly getSnapshot: () => SubmitState;
  // Sans effet pendant un envoi ou une fois la partie enregistrée : un effet
  // React lancé deux fois n'envoie la partie qu'une fois.
  readonly submit: () => void;
};

export function createSubmitter(
  send: () => Promise<ApiResult<FinishResponse>>
): Submitter {
  const listeners = new Set<() => void>();
  let state: SubmitState = { kind: 'idle' };

  const set = (next: SubmitState) => {
    state = next;
    for (const listener of listeners) listener();
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => state,
    submit() {
      if (state.kind === 'sending' || state.kind === 'done') return;
      if (state.kind === 'rejected' && state.code !== 'server_error') return;
      set({ kind: 'sending' });
      void send()
        .then((result) => {
          if (result.ok) set({ kind: 'done', response: result.data });
          else if (result.kind === 'network') set({ kind: 'offline' });
          else
            set({
              kind: 'rejected',
              code: result.code,
              message: result.message,
            });
        })
        .catch(() => set({ kind: 'offline' }));
    },
  };
}
