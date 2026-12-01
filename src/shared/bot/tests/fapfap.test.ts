import { describe, expect, it } from "vitest";
import { createRng } from "../../engine/core/src/random";
import {
  DEFAULT_FAPFAP_CONFIG,
  createGameFromDeck,
  fapfapEngine,
  remainingHand,
  type FapFapCard,
  type FapFapState,
} from "../../engine/fapfap/src/index";
import type { BotLevel } from "../src/bot";
import { createFapFapBot } from "../src/fapfap/levels";
import { simulateGames } from "../src/simulator";

const LEVELS: readonly BotLevel[] = ["facile", "moyen", "difficile"];
const TABLES = [
  ["a", "b"],
  ["a", "b", "c"],
  ["a", "b", "c", "d"],
] as const;

// Cartes que le joueur ne doit jamais voir : mains des autres et paquet non
// distribué.
function hiddenFrom(state: FapFapState, player: string): string[] {
  return [
    ...state.seats
      .filter((seat) => seat.id !== player)
      .flatMap((seat) => remainingHand(state, seat).map((card) => card.id)),
    ...state.undealt.map((card) => card.id),
  ];
}

describe("bots de FapFap", () => {
  for (const level of LEVELS) {
    it(`${level} : ne reçoit jamais de carte cachée et ne joue que des coups permis`, async () => {
      const rng = createRng(`vue-${level}`);
      let checked = 0;
      for (let game = 0; game < 45; game++) {
        const players = TABLES[game % TABLES.length];
        const bots = new Map<string, ReturnType<typeof createFapFapBot>>(
          players.map((id) => [id, createFapFapBot(level, rng, { samples: 12 })]),
        );
        let state = fapfapEngine.createGame(
          { ...DEFAULT_FAPFAP_CONFIG, koraEnabled: game % 2 === 0 },
          players,
          `${level}-${game}`,
        );
        while (!fapfapEngine.isFinished(state)) {
          const player = state.seats[state.turn!].id;
          const view = fapfapEngine.viewFor(state, player);
          const legal = fapfapEngine.legalActions(state, player);
          const seen = JSON.stringify({ view, legal });
          for (const id of hiddenFrom(state, player)) {
            expect(seen.includes(`"${id}"`), `${player} recevrait ${id}`).toBe(false);
          }
          const chosen = await bots.get(player)!.chooseAction(view, legal, 0);
          expect(legal).toContainEqual(chosen);
          state = fapfapEngine.applyAction(state, player, chosen);
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(300);
    });
  }

  it("le bot moyen tente le Kora de départ avec un 3 quand il ouvre de plein droit", async () => {
    const card = (rank: FapFapCard["rank"], suit: FapFapCard["suit"]): FapFapCard => ({
      id: `${rank}-${suit}`,
      rank,
      suit,
      value: Number(rank),
    });
    const hands = [
      [
        card("10", "hearts"),
        card("9", "clubs"),
        card("3", "diamonds"),
        card("8", "spades"),
        card("9", "hearts"),
      ],
      [
        card("10", "clubs"),
        card("7", "spades"),
        card("9", "spades"),
        card("8", "hearts"),
        card("6", "clubs"),
      ],
    ];
    const used = new Set(hands.flat().map((c) => c.id));
    const rest = fapfapEngine
      .createGame(DEFAULT_FAPFAP_CONFIG, ["x", "y"], "reste")
      .seats.flatMap((s) => s.hand)
      .concat(fapfapEngine.createGame(DEFAULT_FAPFAP_CONFIG, ["x", "y"], "reste").undealt)
      .filter((c) => !used.has(c.id));
    const state = createGameFromDeck(
      { ...DEFAULT_FAPFAP_CONFIG, koraEnabled: true },
      ["a", "b"],
      [...hands.flat(), ...rest],
    );
    const bot = createFapFapBot("moyen", createRng("kora"));
    // Plusieurs graines : la part d'erreur du bot moyen ne doit pas compter.
    let tries = 0;
    for (let i = 0; i < 20; i++) {
      const chosen = await createFapFapBot("moyen", createRng(`kora-${i}`)).chooseAction(
        fapfapEngine.viewFor(state, "a"),
        fapfapEngine.legalActions(state, "a"),
        0,
      );
      if (chosen.type === "play" && chosen.cardId === "3-diamonds") tries++;
    }
    expect(bot.level).toBe("moyen");
    expect(tries).toBeGreaterThanOrEqual(15);
  });

  // Chaque niveau bat le précédent en tête-à-tête, le premier joueur
  // alternant d'une manche à l'autre (simulateGames).
  async function winShare(strong: BotLevel, weak: BotLevel, games: number): Promise<number> {
    const rng = createRng(`${strong}-${weak}`);
    const bots = {
      fort: createFapFapBot(strong, rng, { samples: 30 }),
      faible: createFapFapBot(weak, rng),
    };
    const report = await simulateGames(fapfapEngine, (id) => bots[id as "fort" | "faible"], {
      config: { ...DEFAULT_FAPFAP_CONFIG, koraEnabled: true },
      players: ["fort", "faible"],
      games,
      seed: `${strong}-${weak}`,
    });
    expect(report.errors).toEqual([]);
    const decided = report.winsByPlayer.fort + report.winsByPlayer.faible;
    return report.winsByPlayer.fort / decided;
  }

  it("le moyen bat le facile, le difficile bat le moyen", async () => {
    const medium = await winShare("moyen", "facile", 600);
    const hard = await winShare("difficile", "moyen", 300);
    console.log(
      `moyen contre facile : ${(medium * 100).toFixed(1)} %, difficile contre moyen : ${(hard * 100).toFixed(1)} %`,
    );
    expect(medium).toBeGreaterThan(0.52);
    expect(hard).toBeGreaterThan(0.52);
  });
});
