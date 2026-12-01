// Ce qu'un bot de FapFap peut savoir, tiré de sa seule vue (viewFor) : sa
// main, les cartes posées dans les plis, et les motifs qu'un adversaire n'a
// plus, parce qu'il ne les a pas fournis quand ils étaient demandés.

import {
  createFapFapDeck,
  type FapFapCard,
  type FapFapView,
  type Suit,
} from "../../../engine/fapfap/src/index";

export interface FapFapKnowledge {
  readonly hand: readonly FapFapCard[];
  // Cartes que le bot n'a jamais vues : mains des autres et paquet non
  // distribué, mêlés, puisqu'il ne peut pas les distinguer.
  readonly unseen: readonly FapFapCard[];
  // Motifs qu'un joueur ne possède plus.
  readonly voids: ReadonlyMap<string, ReadonlySet<Suit>>;
  // Numéro du pli en cours, de 1 à 5.
  readonly trickNumber: number;
}

export function knowledgeFromView(view: FapFapView): FapFapKnowledge {
  const hand = view.seats.find((seat) => seat.id === view.me)?.hand ?? [];
  const seen = new Set(hand.map((card) => card.id));
  const voids = new Map<string, Set<Suit>>();
  for (const trick of view.tricks) {
    const led = trick.plays[0]?.card.suit;
    for (const play of trick.plays) {
      seen.add(play.card.id);
      if (led !== undefined && play.card.suit !== led) {
        const suits = voids.get(play.playerId) ?? new Set<Suit>();
        suits.add(led);
        voids.set(play.playerId, suits);
      }
    }
  }
  return {
    hand,
    unseen: createFapFapDeck().filter((card) => !seen.has(card.id)),
    voids,
    trickNumber: view.tricks.length,
  };
}
