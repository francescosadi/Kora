// Parties bot contre bot, pour tous les jeux qui respectent le contrat
// CardGameEngine. Le simulateur ne passe que par le contrat : chaque bot reçoit
// viewFor et legalActions, et chaque coup est vérifié avant d'être appliqué.
// Sert aux tests de robustesse et, plus tard, à l'équilibrage des règles
// (docs/ARCHITECTURE.md, section 5.5).

import type {
  CardGameEngine,
  GameResult,
  PlayerId,
  TableConfig,
} from "../../engine/core/src/engine";
import type { Bot } from "./bot";

export interface SimulationOptions<Config extends TableConfig> {
  readonly config: Config;
  // Ordre de la table de la première partie. Le premier joueur tourne ensuite
  // d'une partie à l'autre.
  readonly players: readonly PlayerId[];
  readonly games: number;
  // Graine de la simulation : la partie n reçoit la graine "<seed>/<n>".
  readonly seed: string;
  readonly budgetMs?: number;
}

export interface SimulationReport {
  readonly gamesPlayed: number;
  readonly actionsPlayed: number;
  readonly illegalActions: number;
  // Une ligne par partie interrompue : graine et message, pour la rejouer.
  readonly errors: readonly string[];
  readonly outcomes: Readonly<Record<GameResult["outcome"], number>>;
  readonly winsByPlayer: Readonly<Record<PlayerId, number>>;
}

// Garde-fou contre une partie qui ne se terminerait jamais.
const MAX_ACTIONS_PER_GAME = 1000;

function rotate(players: readonly PlayerId[], steps: number): PlayerId[] {
  const k = steps % players.length;
  return [...players.slice(k), ...players.slice(0, k)];
}

// Deux actions sont les mêmes si elles ont le même contenu, pas seulement la
// même référence : un bot peut reconstruire l'action au lieu de la recopier.
function sameAction(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export async function simulateGames<
  State,
  Action,
  View,
  Config extends TableConfig,
  Result extends GameResult,
>(
  engine: CardGameEngine<State, Action, View, Config, Result>,
  botFor: (player: PlayerId) => Bot<View, Action>,
  options: SimulationOptions<Config>,
): Promise<SimulationReport> {
  const outcomes = { win: 0, tie: 0, void: 0 };
  const winsByPlayer: Record<PlayerId, number> = Object.fromEntries(
    options.players.map((id) => [id, 0]),
  );
  const errors: string[] = [];
  let illegalActions = 0;
  let actionsPlayed = 0;
  let gamesPlayed = 0;

  for (let n = 0; n < options.games; n++) {
    const seed = `${options.seed}/${n}`;
    const players = rotate(options.players, n);
    try {
      let state = engine.createGame(options.config, players, seed);
      let actions = 0;

      while (!engine.isFinished(state)) {
        if (++actions > MAX_ACTIONS_PER_GAME) {
          throw new Error(`plus de ${MAX_ACTIONS_PER_GAME} actions sans fin de partie`);
        }
        const player = players.find((p) => engine.legalActions(state, p).length > 0);
        if (player === undefined) {
          throw new Error("partie bloquee : aucun joueur n'a de coup autorise");
        }
        const legal = engine.legalActions(state, player);
        const view = engine.viewFor(state, player);
        const chosen = await botFor(player).chooseAction(view, legal, options.budgetMs ?? 0);
        if (!legal.some((action) => sameAction(action, chosen))) {
          illegalActions++;
          throw new Error(`coup illegal de ${player} : ${JSON.stringify(chosen)}`);
        }
        state = engine.applyAction(state, player, chosen);
        actionsPlayed++;
      }

      const result = engine.computeResult(state);
      outcomes[result.outcome]++;
      if (result.outcome === "win") {
        for (const id of result.players) winsByPlayer[id] = (winsByPlayer[id] ?? 0) + 1;
      }
      gamesPlayed++;
    } catch (error) {
      errors.push(`${seed} : ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return { gamesPlayed, actionsPlayed, illegalActions, errors, outcomes, winsByPlayer };
}
