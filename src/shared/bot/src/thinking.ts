import type { Rng } from "../../engine/core/src/random";

// Un temps de réflexion simulé entre 600 et 1 200 millisecondes, pour que le
// joueur voie les coups adverses se jouer. C'est l'interface qui attend : le
// bot, lui, répond tout de suite, ce qui permet de simuler des milliers de
// parties en quelques secondes.
export const MIN_THINKING_MS = 600;
export const MAX_THINKING_MS = 1200;

export function simulatedThinkingMs(rng: Rng): number {
  return MIN_THINKING_MS + rng.nextInt(MAX_THINKING_MS - MIN_THINKING_MS + 1);
}
