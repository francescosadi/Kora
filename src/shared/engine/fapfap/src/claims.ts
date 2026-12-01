// Les revendications (section 8) : vérifiées dès la fin de la distribution,
// avant le premier pli. Une main qui en remplit plusieurs compte pour la plus
// forte ; entre joueurs, la catégorie la plus haute l'emporte ; dans une même
// catégorie, le carré le plus faible ou la somme la plus petite gagne, et
// toute autre égalité se règle par une reboxe (A.2.5, A.2.7).

import { CLAIM_ORDER, type Claim, type ClaimCategory, type FapFapCard } from "./types";

// Plus haute somme qui entre dans la revendication « somme de 21 ou moins ».
export const LOW_SUM_LIMIT = 21;

function countByValue(hand: readonly FapFapCard[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const card of hand) counts.set(card.value, (counts.get(card.value) ?? 0) + 1);
  return counts;
}

// Les cartes qui font la revendication, mises en avant en fin de manche : les
// trois 7, les trois 3 ou le carré ; toute la main pour une couleur ou une
// somme de 21 ou moins.
export function claimCards(hand: readonly FapFapCard[], claim: Claim): FapFapCard[] {
  switch (claim.category) {
    case "three_sevens":
      return hand.filter((card) => card.value === 7);
    case "three_threes":
      return hand.filter((card) => card.value === 3);
    case "four_of_a_kind":
      return hand.filter((card) => card.value === claim.tieBreak);
    default:
      return [...hand];
  }
}

// La meilleure revendication d'une main de cinq cartes, ou null.
export function bestClaim(playerId: string, hand: readonly FapFapCard[]): Claim | null {
  const counts = countByValue(hand);
  const sum = hand.reduce((total, card) => total + card.value, 0);
  // Seuls trois 7 et trois 3 sont des revendications de triplet (A.2.6) ; quatre
  // 7 ou quatre 3 comptent comme le triplet, plus fort que le carré.
  if ((counts.get(7) ?? 0) >= 3) return { playerId, category: "three_sevens", tieBreak: 0 };
  if ((counts.get(3) ?? 0) >= 3) return { playerId, category: "three_threes", tieBreak: 0 };
  for (const [value, count] of counts) {
    if (count === 4) return { playerId, category: "four_of_a_kind", tieBreak: value };
  }
  if (hand.length > 0 && hand.every((card) => card.suit === hand[0].suit)) {
    return { playerId, category: "flush", tieBreak: 0 };
  }
  if (sum <= LOW_SUM_LIMIT) return { playerId, category: "low_sum", tieBreak: sum };
  return null;
}

export type ClaimOutcome =
  | { readonly kind: "none" }
  | { readonly kind: "win"; readonly claim: Claim }
  // Égalité dans la meilleure catégorie : la donne est reboxée.
  | { readonly kind: "reboxe"; readonly category: ClaimCategory; readonly players: string[] };

function rank(category: ClaimCategory): number {
  return CLAIM_ORDER.indexOf(category);
}

export function resolveClaims(claims: readonly Claim[]): ClaimOutcome {
  if (claims.length === 0) return { kind: "none" };
  const top = Math.min(...claims.map((claim) => rank(claim.category)));
  const best = claims.filter((claim) => rank(claim.category) === top);
  // Carré et somme : la plus petite valeur gagne. Couleur : aucun départage.
  const category = best[0].category;
  const contenders =
    category === "flush"
      ? best
      : best.filter((claim) => claim.tieBreak === Math.min(...best.map((c) => c.tieBreak)));
  if (contenders.length === 1) return { kind: "win", claim: contenders[0] };
  return { kind: "reboxe", category, players: contenders.map((claim) => claim.playerId) };
}
