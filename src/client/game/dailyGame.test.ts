import { describe, expect, it } from 'vitest';
import {
  createDailyDeal,
  createDailyRobots,
  PLAYER_ID,
} from '../../shared/daily';
import {
  fapfapEngine,
  type FapFapState,
} from '../../shared/engine/fapfap/src/index';
import { createDailyGame, type Move } from './dailyGame';

const instant = () => Promise.resolve();
const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

// Joue la partie du jour jusqu'au bout : le joueur prend toujours sa
// première carte jouable.
async function playWholeDay(day: string): Promise<readonly Move[]> {
  const game = createDailyGame(createDailyDeal(day), {
    wait: instant,
    yieldToUi: instant,
    trickPauseMs: 0,
  });
  game.start();
  for (let guard = 0; guard < 10_000; guard++) {
    const snapshot = game.getSnapshot();
    if (snapshot.view.phase === 'finished' && snapshot.shownTrick === null)
      break;
    const first = snapshot.legalCardIds[0];
    if (first !== undefined) expect(game.play(first)).toBe(true);
    await nextTask();
  }
  expect(game.getSnapshot().view.phase).toBe('finished');
  return game.getMoves();
}

// Ce que fera le serveur : rejouer la liste avec des robots neufs, en
// vérifiant que chaque coup de robot est bien celui qu'ils choisissent.
async function replay(
  day: string,
  moves: readonly Move[]
): Promise<FapFapState> {
  const deal = createDailyDeal(day);
  const robots = createDailyRobots(deal);
  let state = deal.state;
  for (const move of moves) {
    if (move.playerId !== PLAYER_ID) {
      const robot = move.playerId === 'ebo' ? robots.ebo : robots.nana;
      const chosen = await robot.chooseAction(
        fapfapEngine.viewFor(state, move.playerId),
        fapfapEngine.legalActions(state, move.playerId),
        0
      );
      expect(chosen).toEqual({ type: 'play', cardId: move.cardId });
    }
    state = fapfapEngine.applyAction(state, move.playerId, {
      type: 'play',
      cardId: move.cardId,
    });
  }
  return state;
}

describe('la partie du jour côté client', () => {
  it('garde la liste complète des coups, que le serveur peut rejouer à l’identique', async () => {
    // Un lundi (robots faciles) et un jeudi (un robot difficile).
    for (const day of ['2026-11-30', '2026-12-03']) {
      const moves = await playWholeDay(day);
      expect(moves.length).toBeGreaterThan(0);
      const replayed = await replay(day, moves);
      expect(fapfapEngine.isFinished(replayed)).toBe(true);
    }
  });

  it('refuse une carte qui n’est pas jouable', () => {
    const game = createDailyGame(createDailyDeal('2026-11-30'), {
      wait: instant,
      yieldToUi: instant,
      trickPauseMs: 0,
    });
    expect(game.play('not-a-card')).toBe(false);
    expect(game.getMoves()).toEqual([]);
  });
});
