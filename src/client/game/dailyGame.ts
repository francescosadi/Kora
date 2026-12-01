// La partie du jour, côté client : l'état du moteur, les robots, et la liste
// complète des coups joués, que le serveur rejouera pour calculer le score.
//
// Le contrôleur vit hors de React. Chaque coup d'un robot n'est calculé
// qu'une fois : un effet React lancé deux fois (mode strict) ne doit pas
// faire avancer deux fois le hasard d'un robot, sinon le serveur ne
// retrouverait plus les mêmes coups.

import { simulatedThinkingMs } from '../../shared/bot/src/thinking';
import type { Bot } from '../../shared/bot/src/bot';
import {
  createDailyRobots,
  EBO_ID,
  NANA_ID,
  PLAYER_ID,
  type DailyDeal,
  type RobotId,
} from '../../shared/daily';
import { createRng } from '../../shared/engine/core/src/random';
import {
  fapfapEngine,
  type FapFapAction,
  type FapFapState,
  type FapFapView,
  type Trick,
} from '../../shared/engine/fapfap/src/index';

export type Move = {
  // Numéro du pli, de 1 à 5.
  readonly trick: number;
  readonly playerId: string;
  readonly cardId: string;
};

export type GameSnapshot = {
  // Ce que le joueur a le droit de voir, et rien d'autre.
  readonly view: FapFapView;
  // Cartes jouables maintenant ; vide quand ce n'est pas au joueur de jouer.
  readonly legalCardIds: readonly string[];
  readonly moves: readonly Move[];
  // Pli qui vient de se terminer, laissé un instant sur le tapis.
  readonly shownTrick: Trick | null;
  // Robot en train de réfléchir.
  readonly thinking: RobotId | null;
};

export type DailyGameOptions = {
  readonly wait: (ms: number) => Promise<void>;
  readonly yieldToUi: () => Promise<void>;
  // Durée pendant laquelle un pli terminé reste sur le tapis.
  readonly trickPauseMs: number;
};

export type DailyGame = {
  readonly subscribe: (listener: () => void) => () => void;
  readonly getSnapshot: () => GameSnapshot;
  // Lance les robots si c'est à eux d'ouvrir. Sans effet au second appel.
  readonly start: () => void;
  // Joue une carte du joueur ; renvoie false si le coup n'est pas permis.
  readonly play: (cardId: string) => boolean;
  readonly getMoves: () => readonly Move[];
};

function openTrick(state: FapFapState): Trick | undefined {
  const last = state.tricks[state.tricks.length - 1];
  return state.phase === 'tricks' &&
    last !== undefined &&
    last.winnerId === null
    ? last
    : undefined;
}

function seatToPlay(state: FapFapState): string | null {
  return state.turn === null ? null : (state.seats[state.turn]?.id ?? null);
}

export function createDailyGame(
  deal: DailyDeal,
  options: DailyGameOptions
): DailyGame {
  const robots = createDailyRobots(deal, options.yieldToUi);
  // Le temps de réflexion affiché a son propre hasard : il ne touche pas à
  // celui des robots.
  const thinkingRng = createRng(`${deal.seed}:thinking`);
  const listeners = new Set<() => void>();

  let state = deal.state;
  let moves: readonly Move[] = [];
  let shownTrick: Trick | null = null;
  let thinking: RobotId | null = null;
  // Un robot réfléchit ou un pli reste affiché : le joueur attend.
  let busy = false;
  let started = false;

  function robotFor(
    id: string
  ): { id: RobotId; bot: Bot<FapFapView, FapFapAction> } | null {
    if (id === EBO_ID) return { id: EBO_ID, bot: robots[EBO_ID] };
    if (id === NANA_ID) return { id: NANA_ID, bot: robots[NANA_ID] };
    return null;
  }

  function build(): GameSnapshot {
    const playerTurn = !busy && seatToPlay(state) === PLAYER_ID;
    return {
      view: fapfapEngine.viewFor(state, PLAYER_ID),
      legalCardIds: playerTurn
        ? fapfapEngine
            .legalActions(state, PLAYER_ID)
            .flatMap((action) =>
              action.type === 'play' ? [action.cardId] : []
            )
        : [],
      moves,
      shownTrick,
      thinking,
    };
  }

  let snapshot = build();

  function emit(): void {
    snapshot = build();
    for (const listener of listeners) listener();
  }

  // Applique un coup et renvoie le pli qu'il vient de fermer, s'il y en a un.
  function apply(playerId: string, cardId: string): Trick | null {
    const trickNumber = openTrick(state)?.number ?? 0;
    state = fapfapEngine.applyAction(state, playerId, { type: 'play', cardId });
    moves = [...moves, { trick: trickNumber, playerId, cardId }];
    return (
      state.tricks.find(
        (t) => t.number === trickNumber && t.winnerId !== null
      ) ?? null
    );
  }

  // Laisse un pli terminé sur le tapis le temps que le joueur le voie.
  async function showClosed(closed: Trick | null): Promise<void> {
    if (closed !== null) {
      shownTrick = closed;
      emit();
      await options.wait(options.trickPauseMs);
      shownTrick = null;
    }
    emit();
  }

  async function runRobots(): Promise<void> {
    busy = true;
    try {
      while (!fapfapEngine.isFinished(state)) {
        const robot = robotFor(seatToPlay(state) ?? PLAYER_ID);
        if (robot === null) break;
        thinking = robot.id;
        emit();
        const startedAt = Date.now();
        const thinkingMs = simulatedThinkingMs(thinkingRng);
        const action = await robot.bot.chooseAction(
          fapfapEngine.viewFor(state, robot.id),
          fapfapEngine.legalActions(state, robot.id),
          0
        );
        // Un robot rapide attend le reste de son temps de réflexion ; un robot
        // lent, lui, a déjà fait patienter le joueur assez longtemps.
        await options.wait(Math.max(0, thinkingMs - (Date.now() - startedAt)));
        thinking = null;
        if (action.type !== 'play') break;
        await showClosed(apply(robot.id, action.cardId));
      }
    } catch (error) {
      console.error('Kora: a robot could not play', error);
    } finally {
      thinking = null;
      busy = false;
      emit();
    }
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    start() {
      if (started) return;
      started = true;
      void runRobots();
    },
    play(cardId) {
      if (!snapshot.legalCardIds.includes(cardId)) return false;
      busy = true;
      const closed = apply(PLAYER_ID, cardId);
      void (async () => {
        await showClosed(closed);
        busy = false;
        await runRobots();
      })();
      return true;
    },
    getMoves: () => moves,
  };
}
