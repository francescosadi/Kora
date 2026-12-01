// Le rejeu d'une partie : le serveur recrée la donne du jour, fait jouer les
// robots et applique les coups du joueur un par un. C'est lui, et lui seul,
// qui calcule le résultat.

import type { ErrorCode, Points } from '../shared/api';
import {
  createDailyDealFromSeed,
  createDailyRobots,
  EBO_ID,
  NANA_ID,
  PLAYER_ID,
  type DayKey,
} from '../shared/daily';
import {
  fapfapEngine,
  type FapFapResult,
  type FapFapState,
} from '../shared/engine/fapfap/src/index';

// Une partie compte au plus cinq coups du joueur (cinq plis).
export const MAX_PLAYER_MOVES = 5;

export type ReplaySuccess = {
  readonly ok: true;
  readonly state: FapFapState;
  readonly result: FapFapResult;
  // Numéro du pli de chaque coup du joueur, dans l'ordre des coups.
  readonly tricks: readonly number[];
};

export type ReplayFailure = {
  readonly ok: false;
  readonly code: Extract<
    ErrorCode,
    'illegal_move' | 'incomplete_moves' | 'extra_moves'
  >;
  readonly message: string;
};

function openTrickNumber(state: FapFapState): number {
  return state.tricks[state.tricks.length - 1]?.number ?? 0;
}

export async function replayDay(
  dayKey: DayKey,
  seed: string,
  moves: readonly string[]
): Promise<ReplaySuccess | ReplayFailure> {
  const deal = createDailyDealFromSeed(dayKey, seed);
  const robots = createDailyRobots(deal);
  let state = deal.state;
  const tricks: number[] = [];
  let next = 0;

  // Au plus 15 coups dans une manche à trois : la garde ne sert qu'en cas de bug.
  for (let guard = 0; !fapfapEngine.isFinished(state) && guard < 64; guard++) {
    const seat = state.turn === null ? undefined : state.seats[state.turn];
    if (seat === undefined) break;

    if (seat.id === PLAYER_ID) {
      const cardId = moves[next];
      if (cardId === undefined) {
        return {
          ok: false,
          code: 'incomplete_moves',
          message: `The game is not over after ${moves.length} move(s): your move ${next + 1} is missing.`,
        };
      }
      const legal = fapfapEngine.legalActions(state, PLAYER_ID);
      if (!legal.some((a) => a.type === 'play' && a.cardId === cardId)) {
        return {
          ok: false,
          code: 'illegal_move',
          message: `Move ${next + 1} (${cardId}) is not allowed at that point of the game.`,
        };
      }
      tricks.push(openTrickNumber(state));
      state = fapfapEngine.applyAction(state, PLAYER_ID, {
        type: 'play',
        cardId,
      });
      next++;
      continue;
    }

    const robot =
      seat.id === EBO_ID
        ? robots[EBO_ID]
        : seat.id === NANA_ID
          ? robots[NANA_ID]
          : null;
    if (robot === null) break;
    const action = await robot.chooseAction(
      fapfapEngine.viewFor(state, seat.id),
      fapfapEngine.legalActions(state, seat.id),
      0
    );
    state = fapfapEngine.applyAction(state, seat.id, action);
  }

  if (!fapfapEngine.isFinished(state)) {
    return {
      ok: false,
      code: 'incomplete_moves',
      message: 'The game could not be finished with these moves.',
    };
  }
  if (next < moves.length) {
    return {
      ok: false,
      code: 'extra_moves',
      message: `The game ended after ${next} of your moves, but ${moves.length} were sent.`,
    };
  }
  return { ok: true, state, result: fapfapEngine.computeResult(state), tricks };
}

// 0 pour une défaite, 1 pour une victoire, 2 pour une victoire par Kora.
export function pointsFor(result: FapFapResult): Points {
  if (result.outcome !== 'win' || !result.players.includes(PLAYER_ID)) return 0;
  return result.stakeMultiplier >= 2 ? 2 : 1;
}
