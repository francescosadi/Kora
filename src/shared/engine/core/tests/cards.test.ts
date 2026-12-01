import { describe, expect, it } from "vitest";
import {
  RANKS,
  SUITS,
  cardColor,
  createStandardDeck,
  isJoker,
  standardSuitedCards,
  type SuitedCard,
} from "../src/cards";

describe("jeu commun de 54 cartes", () => {
  const deck = createStandardDeck();

  it("comporte 54 cartes aux identifiants uniques", () => {
    expect(deck).toHaveLength(54);
    expect(new Set(deck.map((c) => c.id)).size).toBe(54);
  });

  it("comporte chaque rang du 2 à l'As, Valet, Dame et Roi compris, dans chaque enseigne", () => {
    const suited = deck.filter((c): c is SuitedCard => !isJoker(c));
    expect(suited).toHaveLength(52);
    for (const suit of SUITS) {
      expect(suited.filter((c) => c.suit === suit).map((c) => c.rank)).toEqual([...RANKS]);
    }
    expect(RANKS).toEqual(["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"]);
  });

  it("comporte un Joker rouge et un Joker noir, sans enseigne", () => {
    const jokers = deck.filter(isJoker);
    expect(jokers.map((j) => j.id)).toEqual(["joker-red", "joker-black"]);
    expect(jokers.map(cardColor)).toEqual(["red", "black"]);
    for (const joker of jokers) {
      expect("suit" in joker).toBe(false);
    }
  });

  it("donne le rouge au cœur et au carreau, le noir au pique et au trèfle", () => {
    const colorOf = (id: string) => cardColor(deck.find((c) => c.id === id)!);
    expect(colorOf("7-hearts")).toBe("red");
    expect(colorOf("7-diamonds")).toBe("red");
    expect(colorOf("7-spades")).toBe("black");
    expect(colorOf("7-clubs")).toBe("black");
  });

  it("donne un paquet neuf à chaque appel", () => {
    expect(createStandardDeck()).not.toBe(deck);
    expect(standardSuitedCards()).toHaveLength(52);
  });
});
