import { describe, expect, it } from "vitest";
import { bestClaim, resolveClaims } from "../src/claims";
import { nextRoundPlayers } from "../src/engine";
import { hand, rigged } from "./helpers";

const category = (codes: string) => bestClaim("j1", hand(codes))?.category ?? null;
const ids = (codes: string) => hand(codes).map((card) => card.id);

describe("revendications d'une main (section 8)", () => {
  it("reconnaît chaque revendication", () => {
    expect(category("7h 7d 7c 10h 9s")).toBe("three_sevens");
    expect(category("3h 3d 3c 10h 9s")).toBe("three_threes");
    expect(category("8h 8d 8c 8s 10h")).toBe("four_of_a_kind");
    expect(category("10h 9h 8h 6h 4h")).toBe("flush");
    expect(category("3h 3d 4c 4s 4h")).toBe("low_sum"); // 18
    expect(category("3h 4d 5c 4s 5h")).toBe("low_sum"); // 21
  });

  it("ne revendique rien au-delà de 21, ni pour un autre triplet (A.2.6)", () => {
    expect(category("10h 9d 8c 6s 5h")).toBeNull();
    expect(category("4h 4d 4c 10s 9h")).toBeNull();
    expect(category("3h 4d 5c 5s 5h")).toBeNull(); // 22
  });

  it("compte une main pour sa plus forte revendication (quatre 7, trois 3 à petite somme)", () => {
    expect(category("7h 7d 7c 7s 10h")).toBe("three_sevens");
    expect(category("3h 3d 3c 4s 4h")).toBe("three_threes");
  });
});

describe("départage entre joueurs (A.2.3, A.2.5, A.2.7)", () => {
  const claim = (playerId: string, codes: string) => bestClaim(playerId, hand(codes))!;

  it("la revendication la plus haute l'emporte", () => {
    const outcome = resolveClaims([claim("j1", "10h 9h 8h 6h 4h"), claim("j2", "3h 3d 3c 10d 9s")]);
    expect(outcome).toMatchObject({ kind: "win", claim: { playerId: "j2" } });
  });

  it("carré contre carré : le plus faible l'emporte", () => {
    const outcome = resolveClaims([claim("j1", "8h 8d 8c 8s 10h"), claim("j2", "5h 5d 5c 5s 10d")]);
    expect(outcome).toMatchObject({ kind: "win", claim: { playerId: "j2" } });
  });

  it("somme contre somme : la plus petite l'emporte, l'égalité reboxe", () => {
    expect(
      resolveClaims([claim("j1", "3h 4d 5c 4s 5h"), claim("j2", "3d 3s 4h 4c 5d")]),
    ).toMatchObject({ kind: "win", claim: { playerId: "j2" } });
    expect(
      resolveClaims([claim("j1", "3h 4d 5c 4s 5h"), claim("j2", "3d 4h 5d 4c 5s")]),
    ).toMatchObject({ kind: "reboxe", category: "low_sum" });
  });

  it("couleur contre couleur : on reboxe", () => {
    expect(
      resolveClaims([claim("j1", "10h 9h 8h 6h 4h"), claim("j2", "10d 9d 8d 6d 4d")]),
    ).toMatchObject({ kind: "reboxe", category: "flush" });
  });
});

describe("revendication à la distribution", () => {
  it("termine la manche avant le premier pli, et compte simple même pour trois 7 (A.4.6)", () => {
    const state = rigged([hand("7h 7d 7c 10h 9s"), hand("10d 9d 8c 6s 5h")]);
    expect(state.phase).toBe("finished");
    expect(state.result).toMatchObject({
      outcome: "win",
      players: ["j1"],
      stakeMultiplier: 1,
      reason: "claim",
      claim: "three_sevens",
      // Seuls les trois 7 font la revendication.
      winningCardIds: ids("7h 7d 7c"),
    });
  });

  it("un carré : ses quatre cartes sont mises en avant, pas la cinquième", () => {
    const state = rigged([hand("8h 8d 8c 8s 10h"), hand("10d 9d 7c 6s 5h")]);
    expect(state.result).toMatchObject({
      claim: "four_of_a_kind",
      winningCardIds: ids("8h 8d 8c 8s"),
    });
  });

  it("une reboxe ne désigne personne et garde le même premier joueur (A.2.8)", () => {
    const state = rigged([hand("10h 9h 8h 6h 4h"), hand("10d 9d 8d 6d 4d")]);
    expect(state.result).toMatchObject({ outcome: "void", players: [], reason: "reboxe" });
    // Les deux couleurs à égalité, qui causent la reboxe.
    expect(state.result!.winningCardIds).toEqual(ids("10h 9h 8h 6h 4h 10d 9d 8d 6d 4d"));
    expect(nextRoundPlayers(["j1", "j2"], state.result!)).toEqual(["j1", "j2"]);
    expect(nextRoundPlayers(["j1", "j2"], { reason: "last_trick" })).toEqual(["j2", "j1"]);
  });
});
