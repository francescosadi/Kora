// Outils communs aux tests du moteur de FapFap : cartes, donnes fixées et
// suites de coups.

import type { PlayerId } from "../../core/src/engine";
import { createFapFapDeck } from "../src/deck";
import {
  createGameFromDeck,
  DEFAULT_FAPFAP_CONFIG,
  fapfapEngine,
  type FapFapAction,
  type FapFapState,
} from "../src/engine";
import type { FapFapCard } from "../src/types";

export function card(rank: FapFapCard["rank"], suit: FapFapCard["suit"]): FapFapCard {
  return { id: `${rank}-${suit}`, rank, suit, value: Number(rank) };
}

// Raccourci : « 10h », « 3d », « 9c », « 8s ».
export function c(code: string): FapFapCard {
  const suits: Record<string, FapFapCard["suit"]> = {
    h: "hearts",
    d: "diamonds",
    c: "clubs",
    s: "spades",
  };
  return card(code.slice(0, -1) as FapFapCard["rank"], suits[code.slice(-1)]);
}

export function hand(codes: string): FapFapCard[] {
  return codes.split(" ").map(c);
}

// Donne fixée : les mains dans l'ordre des joueurs (le premier joueur
// d'abord), puis le reste du paquet dans son ordre fixe.
export function rigged(
  hands: readonly FapFapCard[][],
  options: { koraEnabled?: boolean; players?: readonly PlayerId[] } = {},
): FapFapState {
  const players = options.players ?? hands.map((_, i) => `j${i + 1}`);
  const used = new Set(hands.flat().map((x) => x.id));
  const rest = createFapFapDeck().filter((x) => !used.has(x.id));
  const config = { ...DEFAULT_FAPFAP_CONFIG, koraEnabled: options.koraEnabled ?? false };
  return createGameFromDeck(config, players, [...hands.flat(), ...rest]);
}

export function playCard(code: string): FapFapAction {
  return { type: "play", cardId: c(code).id };
}

export const TIMEOUT: FapFapAction = { type: "timeout" };
export const LEAVE: FapFapAction = { type: "leave" };

// Applique une suite de coups, chacun joué par le joueur indiqué.
export function play(
  state: FapFapState,
  moves: readonly (readonly [PlayerId, FapFapAction])[],
): FapFapState {
  return moves.reduce((s, [player, action]) => fapfapEngine.applyAction(s, player, action), state);
}

export function current(state: FapFapState): PlayerId | null {
  return state.turn === null ? null : state.seats[state.turn].id;
}
