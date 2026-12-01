import { describe, expect, it } from "vitest";
import { fapfapEngine } from "../src/engine";
import { current, hand, LEAVE, play, playCard, rigged, TIMEOUT } from "./helpers";

// Deux mains sans revendication (sommes au-dessus de 21, ni couleur ni carré).
const J1 = hand("10h 9c 8d 6s 5h");
const J2 = hand("9h 10c 7d 4s 8s");
const ids = (codes: string) => hand(codes).map((card) => card.id);

const legalIds = (state: ReturnType<typeof rigged>, player: string) =>
  fapfapEngine.legalActions(state, player).map((a) => (a.type === "play" ? a.cardId : a.type));

describe("plis (section 6)", () => {
  it("le premier joueur ouvre le premier pli, avec la carte de son choix", () => {
    const state = rigged([J1, J2]);
    expect(state.phase).toBe("tricks");
    expect(current(state)).toBe("j1");
    expect(legalIds(state, "j1")).toHaveLength(5);
    expect(legalIds(state, "j2")).toEqual([]);
  });

  it("on doit fournir le motif demandé quand on le possède", () => {
    const state = play(rigged([J1, J2]), [["j1", playCard("10h")]]);
    expect(legalIds(state, "j2")).toEqual(["9-hearts"]);
    expect(() => fapfapEngine.applyAction(state, "j2", playCard("10c"))).toThrow();
  });

  it("sans le motif demandé, on joue la carte de son choix", () => {
    const state = play(rigged([J1, J2]), [["j1", playCard("6s")]]);
    // j2 a des piques : il doit en fournir un.
    expect(legalIds(state, "j2").sort()).toEqual(["4-spades", "8-spades"]);
    const noClubs = rigged([hand("10h 9c 8d 6s 5h"), hand("9h 10d 7d 4s 8s")]);
    const after = play(noClubs, [["j1", playCard("9c")]]);
    expect(legalIds(after, "j2")).toHaveLength(5);
  });

  it("la plus forte carte du motif prend le contrôle et ouvre le pli suivant", () => {
    const state = play(rigged([J1, J2]), [
      ["j1", playCard("9c")],
      ["j2", playCard("10c")],
    ]);
    expect(state.tricks[0].winnerId).toBe("j2");
    expect(current(state)).toBe("j2");
    expect(state.tricks[1]).toMatchObject({ number: 2, leaderId: "j2", plays: [] });
  });

  it("une carte d'un autre motif ne prend jamais le pli, même plus forte", () => {
    const state = rigged([hand("10h 9c 8d 6s 3h"), hand("9h 10d 7d 4s 8s")]);
    // Premier pli à j1 ; au deuxième, il ouvre le 9 de trèfle.
    const s1 = play(state, [
      ["j1", playCard("10h")],
      ["j2", playCard("9h")],
      ["j1", playCard("9c")],
    ]);
    // j2 n'a pas de trèfle : son 10 de carreau ne prend pas le pli.
    const s2 = play(s1, [["j2", playCard("10d")]]);
    expect(s2.tricks[1].winnerId).toBe("j1");
  });

  it("le gagnant du cinquième pli gagne la manche, le contrôle d'avant ne suffit pas", () => {
    const end = play(rigged([J1, J2]), [
      ["j1", playCard("10h")],
      ["j2", playCard("9h")], // j1
      ["j1", playCard("9c")],
      ["j2", playCard("10c")], // j2
      ["j2", playCard("7d")],
      ["j1", playCard("8d")], // j1
      ["j1", playCard("6s")],
      ["j2", playCard("8s")], // j2
      ["j2", playCard("4s")],
      ["j1", playCard("5h")], // j2 : le 5 de cœur ne prend pas un pli de pique
    ]);
    expect(end.phase).toBe("finished");
    expect(end.result).toMatchObject({
      outcome: "win",
      players: ["j2"],
      stakeMultiplier: 1,
      reason: "last_trick",
      forfeited: [],
      // La carte qui a pris le cinquième pli.
      winningCardIds: ids("4s"),
    });
    expect(end.tricks.map((t) => t.winnerId)).toEqual(["j1", "j2", "j1", "j2", "j2"]);
  });
});

describe("Kora (section 9)", () => {
  // j1 détient le seul carreau, le 3.
  const koraStart = [hand("3d 9c 8s 10h 9h"), hand("10c 7s 9s 8h 6c")];

  it("Kora de départ : la manche s'arrête, chaque perdant paie le double", () => {
    const state = play(rigged(koraStart, { koraEnabled: true }), [["j1", playCard("3d")]]);
    expect(state.phase).toBe("finished");
    expect(state.result).toMatchObject({
      outcome: "win",
      players: ["j1"],
      stakeMultiplier: 2,
      reason: "kora_start",
      winningCardIds: ids("3d"),
    });
  });

  it("sans l'option Kora, le 3 se joue comme une autre carte", () => {
    const state = play(rigged(koraStart), [["j1", playCard("3d")]]);
    expect(state.phase).toBe("tricks");
  });

  it("pas de Kora de départ si un autre joueur possède le motif", () => {
    const hands = [hand("3d 9c 8s 10h 9h"), hand("10d 7s 9s 8h 6c")];
    const state = play(rigged(hands, { koraEnabled: true }), [["j1", playCard("3d")]]);
    expect(state.phase).toBe("tricks");
  });

  // j1 garde le contrôle quatre plis, puis ouvre le cinquième avec le 3 de carreau.
  const toLastTrick = [
    ["j1", playCard("10h")],
    ["j2", playCard("9h")],
    ["j1", playCard("9c")],
    ["j2", playCard("8c")],
    ["j1", playCard("8s")],
    ["j2", playCard("7s")],
    ["j1", playCard("7h")],
    ["j2", playCard("6h")],
  ] as const;

  it("Kora de fin : le 3 ouvre le dernier pli et personne n'a le motif", () => {
    const hands = [hand("10h 9c 8s 7h 3d"), hand("9h 8c 7s 6h 5c")];
    const state = play(rigged(hands, { koraEnabled: true }), [
      ...toLastTrick,
      ["j1", playCard("3d")],
      ["j2", playCard("5c")],
    ]);
    expect(state.result).toMatchObject({
      players: ["j1"],
      stakeMultiplier: 2,
      reason: "kora_end",
      winningCardIds: ids("3d"),
    });
  });

  it("Kora de fin raté : n'importe quelle carte du motif bat le 3", () => {
    const hands = [hand("10h 9c 8s 7h 3d"), hand("9h 8c 7s 6h 5d")];
    const state = play(rigged(hands, { koraEnabled: true }), [
      ...toLastTrick,
      ["j1", playCard("3d")],
      ["j2", playCard("5d")],
    ]);
    expect(state.result).toMatchObject({
      players: ["j2"],
      stakeMultiplier: 1,
      reason: "last_trick",
    });
  });

  it("un joueur écarté qui a le motif annule le Kora de fin ; le 3 gagne à la mise simple (A.4.7)", () => {
    const hands = [hand("10h 9c 8s 7h 3d"), hand("9h 8c 7s 6h 5c"), hand("10d 6s 4h 5s 9s")];
    const state = play(rigged(hands, { koraEnabled: true }), [
      ["j1", playCard("10h")],
      ["j2", playCard("9h")],
      ["j3", TIMEOUT], // j3, qui détient le 10 de carreau, est écarté
      ["j1", playCard("9c")],
      ["j2", playCard("8c")],
      ["j1", playCard("8s")],
      ["j2", playCard("7s")],
      ["j1", playCard("7h")],
      ["j2", playCard("6h")],
      ["j1", playCard("3d")],
      ["j2", playCard("5c")],
    ]);
    expect(state.result).toMatchObject({
      outcome: "win",
      players: ["j1"],
      stakeMultiplier: 1,
      reason: "last_trick",
      forfeited: ["j3"],
    });
  });
});

describe("tour passé et départ (section 10)", () => {
  it("un joueur dont le temps s'écoule est écarté et ne joue plus", () => {
    const hands = [J1, J2, hand("10d 6c 4h 5s 9s")];
    const state = play(rigged(hands), [
      ["j1", playCard("10h")],
      ["j2", playCard("9h")],
      ["j3", TIMEOUT],
    ]);
    expect(state.seats[2].excluded).toBe(true);
    expect(state.tricks[0].winnerId).toBe("j1");
    expect(current(state)).toBe("j1");
    expect(state.tricks[1].plays).toEqual([]);
  });

  it("choix provisoire : la carte d'un joueur parti après avoir joué ne prend pas le pli", () => {
    const hands = [hand("8h 9c 8d 6s 5c"), hand("10h 10c 7d 4s 8s"), hand("6h 6c 4d 5s 9s")];
    const state = play(rigged(hands), [
      ["j1", playCard("8h")],
      ["j2", playCard("10h")],
      ["j2", LEAVE],
      ["j3", playCard("6h")],
    ]);
    expect(state.tricks[0].winnerId).toBe("j1");
  });

  it("choix provisoire : si celui qui doit ouvrir est écarté, le suivant en jeu ouvre", () => {
    const hands = [J1, J2, hand("10d 6c 4h 5s 9s")];
    const state = play(rigged(hands), [
      ["j1", playCard("10h")],
      ["j2", playCard("9h")],
      ["j3", playCard("4h")],
      ["j1", LEAVE], // j1 avait le contrôle
    ]);
    expect(current(state)).toBe("j2");
    expect(state.tricks[1].leaderId).toBe("j2");
  });

  it("au premier pli, un remplaçant du premier joueur ne fait pas de Kora de départ (A.4.8)", () => {
    const hands = [hand("10h 9c 8s 7h 6c"), hand("3d 9h 7s 8c 10c"), hand("4h 6s 5s 9s 8h")];
    const state = play(rigged(hands, { koraEnabled: true }), [
      ["j1", TIMEOUT],
      ["j2", playCard("3d")],
    ]);
    expect(state.phase).toBe("tricks");
  });

  it("au cinquième pli, un remplaçant du gagnant du quatrième ne fait pas de Kora de fin (A.4.8)", () => {
    const hands = [hand("10h 9c 8s 7h 6c"), hand("9h 8c 7s 6h 3d"), hand("4h 5c 4s 5h 10c")];
    const state = play(rigged(hands, { koraEnabled: true }), [
      ["j1", playCard("10h")],
      ["j2", playCard("9h")],
      ["j3", playCard("4h")],
      ["j1", playCard("9c")],
      ["j2", playCard("8c")],
      ["j3", playCard("5c")],
      ["j1", playCard("8s")],
      ["j2", playCard("7s")],
      ["j3", playCard("4s")],
      ["j1", playCard("7h")],
      ["j2", playCard("6h")],
      ["j3", playCard("5h")],
      ["j1", LEAVE], // j1 avait le contrôle du cinquième pli
      ["j2", playCard("3d")], // personne d'autre n'a de carreau
      ["j3", playCard("10c")],
    ]);
    expect(state.result).toMatchObject({
      outcome: "win",
      players: ["j2"],
      stakeMultiplier: 1,
      reason: "last_trick",
    });
  });

  it("tous les joueurs écartés : manche annulée, mises rendues (A.4.9)", () => {
    const state = play(rigged([J1, J2]), [
      ["j1", TIMEOUT],
      ["j2", LEAVE],
    ]);
    expect(state.phase).toBe("finished");
    expect(state.result).toMatchObject({
      outcome: "void",
      players: [],
      stakeMultiplier: 1,
      reason: "cancelled",
      forfeited: [],
      winningCardIds: [],
    });
  });

  it("timeout et départ ne figurent jamais parmi les coups permis", () => {
    const state = rigged([J1, J2]);
    expect(fapfapEngine.legalActions(state, "j1").every((a) => a.type === "play")).toBe(true);
  });
});
