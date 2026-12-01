// Le paquet de FapFap, tiré du jeu commun de 54 cartes (docs/regles/fapfap.md,
// section 2) : du 3 au 10 dans les quatre enseignes, sans le 10 de pique
// (A.1.1). Ni As, ni figures, ni 2, ni Jokers. 31 cartes au total.
// À l'affichage, le cœur s'appelle Koubi et le carreau Zing ; le moteur garde
// les noms techniques.

import { standardSuitedCards, type Rank, type SuitedCard } from "../../core/src/cards";
import type { FapFapCard, FapFapRank } from "./types";

const FAPFAP_RANKS: readonly Rank[] = ["3", "4", "5", "6", "7", "8", "9", "10"];

function inFapFapDeck(card: SuitedCard): card is SuitedCard & { readonly rank: FapFapRank } {
  return FAPFAP_RANKS.includes(card.rank) && !(card.rank === "10" && card.suit === "spades");
}

// Un paquet frais de 31 cartes, dans l'ordre fixe du jeu commun (enseigne par
// enseigne, valeur par valeur). Le mélange part de cet ordre : le changer
// changerait toutes les parties d'une même graine.
export function createFapFapDeck(): FapFapCard[] {
  return standardSuitedCards()
    .filter(inFapFapDeck)
    .map((card) => ({ id: card.id, rank: card.rank, suit: card.suit, value: Number(card.rank) }));
}
