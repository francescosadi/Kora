// Adapté pour le kit : dans Flatta, ces tests du simulateur jouaient Tia 21.
// Ici, ils vérifient les mêmes garanties avec FapFap, seul jeu du kit.

import { describe, expect, it } from "vitest";
import { createRng } from "../../engine/core/src/random";
import {
  DEFAULT_FAPFAP_CONFIG,
  fapfapEngine,
  type FapFapAction,
  type FapFapView,
} from "../../engine/fapfap/src/index";
import type { Bot } from "../src/bot";
import { createFapFapEasyBot } from "../src/fapfap/levels";
import { simulateGames } from "../src/simulator";

function easyBots(seed: string) {
  const bots = new Map<string, Bot<FapFapView, FapFapAction>>();
  return (player: string) => {
    if (!bots.has(player)) bots.set(player, createFapFapEasyBot(createRng(`${seed}-${player}`)));
    return bots.get(player)!;
  };
}

describe("simulateur bot contre bot", () => {
  it("joue 10 000 manches de FapFap sans erreur ni coup illégal", async () => {
    // 2 500 manches par configuration : 2, 3 et 4 joueurs, Kora activé ou non.
    const setups = [
      { players: ["a", "b"], koraEnabled: false },
      { players: ["a", "b"], koraEnabled: true },
      { players: ["a", "b", "c"], koraEnabled: true },
      { players: ["a", "b", "c", "d"], koraEnabled: false },
    ];
    let total = 0;
    for (const [i, setup] of setups.entries()) {
      const report = await simulateGames(fapfapEngine, easyBots(`robustesse-${i}`), {
        config: { ...DEFAULT_FAPFAP_CONFIG, koraEnabled: setup.koraEnabled },
        players: setup.players,
        games: 2500,
        seed: `robustesse-${i}`,
      });
      expect(report.errors).toEqual([]);
      expect(report.illegalActions).toBe(0);
      expect(report.gamesPlayed).toBe(2500);
      // FapFap n'a jamais d'égalité réglée par la table : une égalité reboxe.
      expect(report.outcomes.tie).toBe(0);
      total += report.gamesPlayed;
    }
    expect(total).toBe(10_000);
  });

  it("ne donne aux bots que la vue du joueur et ses coups autorisés", async () => {
    const spy: Bot<FapFapView, FapFapAction> = {
      level: "facile",
      chooseAction(view, legal) {
        expect(JSON.stringify(view)).not.toContain("undealt");
        for (const seat of view.seats) {
          if (seat.id !== view.me) expect(seat.hand).toBeNull();
        }
        return Promise.resolve(legal[0]);
      },
    };
    const report = await simulateGames(fapfapEngine, () => spy, {
      config: DEFAULT_FAPFAP_CONFIG,
      players: ["a", "b", "c"],
      games: 200,
      seed: "espion",
    });
    expect(report.errors).toEqual([]);
  });

  it("repère et compte un coup illégal", async () => {
    const cheater: Bot<FapFapView, FapFapAction> = {
      level: "facile",
      // L'As n'existe pas dans le paquet de FapFap.
      chooseAction: () => Promise.resolve({ type: "play", cardId: "A-spades" }),
    };
    const report = await simulateGames(fapfapEngine, () => cheater, {
      config: DEFAULT_FAPFAP_CONFIG,
      players: ["a", "b"],
      games: 50,
      seed: "tricheur",
    });
    // Les manches gagnées par une revendication se terminent sans que le bot joue.
    expect(report.illegalActions).toBeGreaterThan(0);
    expect(report.errors).toHaveLength(report.illegalActions);
    expect(report.gamesPlayed + report.illegalActions).toBe(50);
  });

  it("refuse une action système envoyée par un bot", async () => {
    const leaver: Bot<FapFapView, FapFapAction> = {
      level: "facile",
      chooseAction: () => Promise.resolve({ type: "timeout" }),
    };
    const report = await simulateGames(fapfapEngine, () => leaver, {
      config: DEFAULT_FAPFAP_CONFIG,
      players: ["a", "b"],
      games: 20,
      seed: "systeme",
    });
    expect(report.illegalActions).toBeGreaterThan(0);
  });

  it("rejoue exactement la même simulation à partir de la même graine", async () => {
    const run = () =>
      simulateGames(fapfapEngine, easyBots("meme"), {
        config: { ...DEFAULT_FAPFAP_CONFIG, koraEnabled: true },
        players: ["a", "b", "c"],
        games: 300,
        seed: "meme",
      });
    expect(await run()).toEqual(await run());
  });

  it("fait tourner le premier joueur d'une manche à l'autre", async () => {
    const firstMovers: string[] = [];
    const recorder: Bot<FapFapView, FapFapAction> = {
      level: "facile",
      chooseAction(view, legal) {
        if (view.tricks.length === 1 && view.tricks[0].plays.length === 0) {
          firstMovers.push(view.me);
        }
        return Promise.resolve(legal[0]);
      },
    };
    await simulateGames(fapfapEngine, () => recorder, {
      config: DEFAULT_FAPFAP_CONFIG,
      players: ["a", "b", "c"],
      games: 60,
      seed: "rotation",
    });
    expect(new Set(firstMovers)).toEqual(new Set(["a", "b", "c"]));
  });
});
