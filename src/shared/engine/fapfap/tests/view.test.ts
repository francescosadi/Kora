// Ce que voit un joueur, et donc un bot : un bot ne reçoit que viewFor et
// legalActions (packages/bots, contrat Bot). Ces tests jouent des milliers
// de manches au hasard et vérifient, à chaque coup et pour chaque joueur,
// qu'aucune carte cachée des autres ni aucune carte non distribuée ne figure
// dans sa vue.
//
// Les deux tests longs ont leur propre délai : une douzaine de secondes
// chacun quand ils tournent seuls, ils frôlaient les 30 s du délai commun
// quand toute la suite tourne en parallèle sur le poste.

import { describe, expect, it } from "vitest";
import { createRng, type Rng } from "../../core/src/random";
import {
  DEFAULT_FAPFAP_CONFIG,
  fapfapEngine,
  remainingHand,
  type FapFapAction,
  type FapFapState,
} from "../src/engine";

const LONG_TEST_MS = 90_000;

const PLAYERS = [
  ["a", "b"],
  ["a", "b", "c"],
  ["a", "b", "c", "d"],
] as const;

// Cartes qu'un joueur ne doit pas connaître : mains des autres, sauf une fois
// la manche terminée, et cartes non distribuées, toujours.
function hiddenFrom(state: FapFapState, player: string): string[] {
  const others =
    state.phase === "finished"
      ? []
      : state.seats
          .filter((seat) => seat.id !== player)
          .flatMap((seat) => remainingHand(state, seat).map((card) => card.id));
  return [...others, ...state.undealt.map((card) => card.id)];
}

function randomMove(state: FapFapState, rng: Rng): [string, FapFapAction] {
  const player = state.seats[state.turn!].id;
  const legal = fapfapEngine.legalActions(state, player);
  return [player, legal[rng.nextInt(legal.length)]];
}

describe("vue d'un joueur et d'un bot", () => {
  it(
    "ne contient jamais les cartes cachées des autres ni le paquet non distribué",
    () => {
      const rng = createRng("vue-fapfap");
      let checked = 0;
      for (let game = 0; game < 150; game++) {
        const players = PLAYERS[game % PLAYERS.length];
        let state = fapfapEngine.createGame(
          { ...DEFAULT_FAPFAP_CONFIG, koraEnabled: game % 2 === 0 },
          players,
          `vue-${game}`,
        );
        for (;;) {
          for (const player of players) {
            const view = JSON.stringify(fapfapEngine.viewFor(state, player));
            for (const id of hiddenFrom(state, player)) {
              expect(view.includes(`"${id}"`), `${player} voit ${id}`).toBe(false);
            }
            checked++;
          }
          if (fapfapEngine.isFinished(state)) break;
          const [player, action] = randomMove(state, rng);
          state = fapfapEngine.applyAction(state, player, action);
        }
      }
      expect(checked).toBeGreaterThan(1500);
    },
    LONG_TEST_MS,
  );

  it("montre au joueur sa propre main, et le nombre de cartes des autres", () => {
    const state = fapfapEngine.createGame(DEFAULT_FAPFAP_CONFIG, ["a", "b", "c"], "main-visible");
    const view = fapfapEngine.viewFor(state, "b");
    expect(view.seats.find((seat) => seat.id === "b")?.hand).not.toBeNull();
    for (const seat of view.seats.filter((s) => s.id !== "b")) {
      expect(seat.hand).toBeNull();
      expect(seat.handCount).toBe(5);
    }
    expect(Object.keys(view)).not.toContain("undealt");
  });
});

describe("parties jouées au hasard", () => {
  it(
    "se terminent toujours avec un résultat conforme aux règles",
    () => {
      const rng = createRng("simulation-fapfap");
      const reasons = new Map<string, number>();
      for (let game = 0; game < 3000; game++) {
        const players = PLAYERS[game % PLAYERS.length];
        let state = fapfapEngine.createGame(
          { ...DEFAULT_FAPFAP_CONFIG, koraEnabled: true },
          players,
          `simulation-${game}`,
        );
        // Paquet complet : 31 cartes, sans doublon, réparties ou non distribuées.
        const all = [...state.seats.flatMap((seat) => seat.hand), ...state.undealt].map(
          (c) => c.id,
        );
        expect(new Set(all).size).toBe(31);

        let moves = 0;
        while (!fapfapEngine.isFinished(state)) {
          const [player, action] = randomMove(state, rng);
          state = fapfapEngine.applyAction(state, player, action);
          moves++;
          expect(moves).toBeLessThanOrEqual(players.length * 5);
        }

        const result = fapfapEngine.computeResult(state);
        reasons.set(result.reason, (reasons.get(result.reason) ?? 0) + 1);
        const isKora = result.reason === "kora_start" || result.reason === "kora_end";
        expect(result.stakeMultiplier).toBe(isKora ? 2 : 1);
        if (result.reason === "reboxe") {
          expect(result).toMatchObject({ outcome: "void", players: [] });
        } else {
          expect(result.outcome).toBe("win");
          expect(result.players).toHaveLength(1);
        }
        if (result.reason === "last_trick" || result.reason === "kora_end") {
          expect(state.tricks).toHaveLength(5);
          expect(state.tricks[4].winnerId).toBe(result.players[0]);
          // Chaque joueur a posé ses cinq cartes, une par pli.
          for (const seat of state.seats) {
            expect(remainingHand(state, seat)).toEqual([]);
          }
        }
      }
      // Chaque issue courante se produit au moins une fois ; la reboxe, trop rare
      // au hasard (deux couleurs ou deux petites sommes égales), est couverte par
      // claims.test.ts.
      for (const reason of ["claim", "kora_start", "kora_end", "last_trick"]) {
        expect(reasons.get(reason) ?? 0, reason).toBeGreaterThan(0);
      }
    },
    LONG_TEST_MS,
  );
});
