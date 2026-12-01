// Types partagés par le moteur de FapFap (docs/regles/fapfap.md, V1.3).
// Rien ici ne dépend du réseau ni d'une interface.

import type { Suit } from "../../core/src/cards";

export type { Suit };

// Du 3 au 10 (section 2) : ni As, ni figures, ni 2.
export type FapFapRank = "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10";

export interface FapFapCard {
  readonly id: string;
  readonly rank: FapFapRank;
  readonly suit: Suit;
  // Valeur faciale, de 3 à 10 : la force dans un motif (A.3.1) et la somme
  // des revendications (section 8).
  readonly value: number;
}

// Revendications, de la plus forte à la plus faible (section 8, A.2.3).
export type ClaimCategory =
  "three_sevens" | "three_threes" | "four_of_a_kind" | "flush" | "low_sum";

export const CLAIM_ORDER: readonly ClaimCategory[] = [
  "three_sevens",
  "three_threes",
  "four_of_a_kind",
  "flush",
  "low_sum",
];

export interface Claim {
  readonly playerId: string;
  readonly category: ClaimCategory;
  // Pour départager deux revendications de même catégorie : la valeur du
  // carré (le plus faible l'emporte) ou la somme (la plus petite l'emporte).
  readonly tieBreak: number;
}
