import { describe, expect, it } from "vitest";
import { SUITS } from "../../core/src/cards";
import { createFapFapDeck } from "../src/deck";

describe("paquet de FapFap (section 2)", () => {
  const deck = createFapFapDeck();

  it("comporte exactement 31 cartes aux identifiants uniques", () => {
    expect(deck).toHaveLength(31);
    expect(new Set(deck.map((c) => c.id)).size).toBe(31);
  });

  it("va du 3 au 10 dans chaque enseigne, sauf le 10 de pique (A.1.1)", () => {
    const numeric = ["3", "4", "5", "6", "7", "8", "9", "10"];
    for (const suit of SUITS) {
      const expected = suit === "spades" ? numeric.slice(0, -1) : numeric;
      expect(deck.filter((c) => c.suit === suit).map((c) => c.rank)).toEqual(expected);
    }
  });

  it("ne contient ni As, ni figures, ni 2, ni Jokers", () => {
    expect(deck.some((c) => ["A", "2", "J", "Q", "K"].includes(c.rank))).toBe(false);
    expect(deck.some((c) => "joker" in c)).toBe(false);
  });
});
