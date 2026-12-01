// FapFap selon le contrat CardGameEngine (docs/ARCHITECTURE.md, section 4),
// règles V1.3 de docs/regles/fapfap.md.
//
// Le moteur gère une seule donne. L'application ou le serveur enchaîne les
// manches avec nextRoundPlayers : le premier joueur tourne après une manche
// jouée, et reste le même après une reboxe (A.2.8).
//
// Déroulement : distribution de cinq cartes, revendications vérifiées
// aussitôt (section 8), puis cinq plis (section 6). Le Kora de départ arrête
// la manche dès le premier pli ouvert ; le Kora de fin se constate à la fin
// du cinquième (section 9).

import type { CardGameEngine, GameResult, PlayerId, TableConfig } from "../../core/src/engine";
import { createRng } from "../../core/src/random";
import { bestClaim, claimCards, resolveClaims } from "./claims";
import { createFapFapDeck } from "./deck";
import type { Claim, ClaimCategory, FapFapCard, Suit } from "./types";

export const HAND_SIZE = 5;
export const TRICK_COUNT = 5;

export interface FapFapConfig extends TableConfig {
  readonly gameId: "fapfap";
  // Option de table, comme dans Tia 21 (section 9).
  readonly koraEnabled: boolean;
}

export const DEFAULT_FAPFAP_CONFIG: FapFapConfig = { gameId: "fapfap", koraEnabled: false };

// "play" est la seule action d'un joueur. "timeout" et "leave" sont émises
// par le système (temps écoulé, départ) : elles ne figurent jamais dans
// legalActions, si bien qu'un bot ne peut pas les choisir.
export type FapFapAction =
  | { readonly type: "play"; readonly cardId: string }
  | { readonly type: "timeout" }
  | { readonly type: "leave" };

export interface FapFapSeat {
  readonly id: PlayerId;
  // Les cinq cartes reçues à la distribution.
  readonly hand: readonly FapFapCard[];
  // Écarté du reste de la manche : temps écoulé ou départ (section 10).
  readonly excluded: boolean;
  readonly left: boolean;
}

export interface TrickPlay {
  readonly playerId: PlayerId;
  readonly card: FapFapCard;
}

export interface Trick {
  // De 1 à 5.
  readonly number: number;
  readonly leaderId: PlayerId;
  readonly plays: readonly TrickPlay[];
  // Gagnant du pli, qui prend le contrôle ; null tant que le pli se joue.
  readonly winnerId: PlayerId | null;
}

export type FapFapReason =
  | "claim"
  | "reboxe"
  | "kora_start"
  | "kora_end"
  // Le gagnant du cinquième pli gagne la manche (section 7).
  | "last_trick"
  // Tous les joueurs écartés : mises rendues (A.4.9).
  | "cancelled";

export interface FapFapResult extends GameResult {
  readonly reason: FapFapReason;
  // Revendication gagnante, ou à égalité pour une reboxe.
  readonly claim: ClaimCategory | null;
  // Joueurs écartés pendant les plis, classés perdants (section 10).
  readonly forfeited: readonly PlayerId[];
}

export interface FapFapState {
  readonly config: FapFapConfig;
  // Ordre de la table à partir du premier joueur de la manche.
  readonly seats: readonly FapFapSeat[];
  // Cartes non distribuées : cachées et hors jeu jusqu'à la fin (A.1.4).
  readonly undealt: readonly FapFapCard[];
  readonly phase: "tricks" | "finished";
  // Plis terminés, puis le pli en cours (winnerId null).
  readonly tricks: readonly Trick[];
  // Siège qui doit jouer, null une fois la manche terminée.
  readonly turn: number | null;
  readonly result: FapFapResult | null;
}

export interface FapFapSeatView {
  readonly id: PlayerId;
  // Cartes encore en main. Visibles pour leur propriétaire, et pour tous une
  // fois la manche terminée ; null quand elles sont cachées.
  readonly hand: readonly FapFapCard[] | null;
  readonly handCount: number;
  readonly excluded: boolean;
  readonly left: boolean;
}

export interface FapFapView {
  readonly gameId: "fapfap";
  readonly me: PlayerId;
  readonly koraEnabled: boolean;
  readonly firstPlayerId: PlayerId;
  readonly phase: FapFapState["phase"];
  readonly currentPlayerId: PlayerId | null;
  readonly seats: readonly FapFapSeatView[];
  // Les cartes jouées dans les plis sont posées au sol, visibles de tous.
  readonly tricks: readonly Trick[];
  // Motif demandé du pli en cours, null avant la première carte.
  readonly ledSuit: Suit | null;
  readonly result: FapFapResult | null;
}

// ---------- Choix isolés ----------

// Distribution : cinq cartes d'affilée par joueur, dans l'ordre de la table,
// comme les donnes fixées de Tia 21. Le mélange rend l'ordre indifférent ;
// seule la relecture d'une graine en dépend.
export function dealHands(
  players: readonly PlayerId[],
  deck: readonly FapFapCard[],
): { hands: FapFapCard[][]; undealt: FapFapCard[] } {
  const hands = players.map((_, i) => deck.slice(i * HAND_SIZE, (i + 1) * HAND_SIZE));
  return { hands, undealt: deck.slice(players.length * HAND_SIZE) };
}

// Choix provisoire : quand le joueur qui doit ouvrir un pli est écarté, le
// premier joueur encore en jeu après lui dans l'ordre de la table ouvre à
// sa place (annexe A, choix provisoires).
export function substituteLeader(seats: readonly FapFapSeat[], intended: number): number | null {
  for (let step = 0; step < seats.length; step++) {
    const index = (intended + step) % seats.length;
    if (!seats[index].excluded) return index;
  }
  return null;
}

// Le Kora est réservé à celui qui ouvre le pli de plein droit (A.4.8) : le
// premier joueur au premier pli, le gagnant du quatrième au cinquième. Un
// remplaçant qui ouvre à la place d'un joueur écarté ne peut jamais en faire.
export function koraPossibleFor(
  trickNumber: number,
  openerId: PlayerId,
  rightfulOpenerId: PlayerId | null,
): boolean {
  if (trickNumber !== 1 && trickNumber !== TRICK_COUNT) return false;
  return openerId === rightfulOpenerId;
}

// Choix provisoire : un joueur écarté après avoir joué dans le pli en cours
// laisse sa carte au sol, mais elle ne prend pas le pli. Le pli revient à la
// plus forte carte du motif demandé parmi les joueurs encore en jeu ; si
// aucun d'eux n'a fourni ce motif, au premier joueur encore en jeu après
// celui qui a ouvert (annexe A, choix provisoires).
export function trickWinner(
  trick: Trick,
  seats: readonly FapFapSeat[],
  leaderIndex: number,
): PlayerId {
  const active = new Set(seats.filter((seat) => !seat.excluded).map((seat) => seat.id));
  const ledSuit = trick.plays[0].card.suit;
  const contenders = trick.plays.filter(
    (play) => active.has(play.playerId) && play.card.suit === ledSuit,
  );
  if (contenders.length > 0) {
    return contenders.reduce((best, play) => (play.card.value > best.card.value ? play : best))
      .playerId;
  }
  const fallback = substituteLeader(seats, leaderIndex);
  return seats[fallback ?? leaderIndex].id;
}

// ---------- Création ----------

function validatePlayers(players: readonly PlayerId[]): void {
  if (players.length < 2 || players.length > 4) {
    throw new Error(`FapFap se joue de 2 à 4 joueurs, ${players.length} fournis.`);
  }
  if (new Set(players).size !== players.length) {
    throw new Error("Chaque joueur ne peut occuper qu'une place à la table.");
  }
}

// Crée une donne à partir d'un paquet déjà ordonné : createGame l'utilise après
// le mélange, les tests et le tutoriel pour fixer la donne. players est
// l'ordre de la table à partir du premier joueur de la manche.
export function createGameFromDeck(
  config: FapFapConfig,
  players: readonly PlayerId[],
  shuffledDeck: readonly FapFapCard[],
): FapFapState {
  validatePlayers(players);
  const { hands, undealt } = dealHands(players, shuffledDeck);
  const seats = players.map<FapFapSeat>((id, i) => ({
    id,
    hand: hands[i],
    excluded: false,
    left: false,
  }));
  const base: FapFapState = {
    config,
    seats,
    undealt,
    phase: "tricks",
    tricks: [{ number: 1, leaderId: players[0], plays: [], winnerId: null }],
    turn: 0,
    result: null,
  };

  // Revendications, avant le premier pli (A.2.1).
  const claims = seats.flatMap((seat) => {
    const claim = bestClaim(seat.id, seat.hand);
    return claim === null ? [] : [claim];
  });
  const outcome = resolveClaims(claims);
  if (outcome.kind === "none") return base;

  const finished = { ...base, phase: "finished" as const, turn: null, tricks: [] };
  const cardsOf = (claim: Claim) =>
    claimCards(seats.find((seat) => seat.id === claim.playerId)!.hand, claim).map((c) => c.id);
  if (outcome.kind === "reboxe") {
    return {
      ...finished,
      result: {
        outcome: "void",
        players: [],
        stakeMultiplier: 1,
        reason: "reboxe",
        claim: outcome.category,
        forfeited: [],
        // Les revendications à égalité, qui ont causé la reboxe.
        winningCardIds: claims
          .filter((claim) => outcome.players.includes(claim.playerId))
          .flatMap(cardsOf),
      },
    };
  }
  // Une revendication fait payer la mise simple, quelle qu'elle soit (A.4.6).
  return {
    ...finished,
    result: {
      outcome: "win",
      players: [outcome.claim.playerId],
      stakeMultiplier: 1,
      reason: "claim",
      claim: outcome.claim.category,
      forfeited: [],
      winningCardIds: cardsOf(outcome.claim),
    },
  };
}

function createGame(config: FapFapConfig, players: readonly PlayerId[], seed: string): FapFapState {
  const deck = createRng(seed).shuffle(createFapFapDeck());
  return createGameFromDeck(config, players, deck);
}

// Ordre de la table de la manche suivante. Après une reboxe, la donne n'a
// pas eu lieu : même premier joueur (A.2.8). Sinon, le rôle passe au joueur
// suivant (section 4).
export function nextRoundPlayers(
  players: readonly PlayerId[],
  result: Pick<FapFapResult, "reason">,
): PlayerId[] {
  if (result.reason === "reboxe") return [...players];
  return [...players.slice(1), ...players.slice(0, 1)];
}

// ---------- Lecture de l'état ----------

function currentTrick(state: FapFapState): Trick | null {
  const last = state.tricks[state.tricks.length - 1];
  return state.phase === "tricks" && last !== undefined && last.winnerId === null ? last : null;
}

// Cartes encore en main : la donne moins les cartes déjà jouées.
export function remainingHand(state: FapFapState, seat: FapFapSeat): FapFapCard[] {
  const played = new Set(
    state.tricks.flatMap((trick) =>
      trick.plays.filter((play) => play.playerId === seat.id).map((play) => play.card.id),
    ),
  );
  return seat.hand.filter((card) => !played.has(card.id));
}

function allowedCards(hand: readonly FapFapCard[], ledSuit: Suit | null): FapFapCard[] {
  if (ledSuit === null) return [...hand];
  // Il faut fournir le motif demandé quand on le possède (section 6).
  const following = hand.filter((card) => card.suit === ledSuit);
  return following.length > 0 ? following : [...hand];
}

function ledSuitOf(trick: Trick | null): Suit | null {
  return trick === null || trick.plays.length === 0 ? null : trick.plays[0].card.suit;
}

// ---------- Actions ----------

function legalActions(state: FapFapState, player: PlayerId): FapFapAction[] {
  if (state.turn === null) return [];
  const seat = state.seats[state.turn];
  if (seat.id !== player) return [];
  return allowedCards(remainingHand(state, seat), ledSuitOf(currentTrick(state))).map((card) => ({
    type: "play",
    cardId: card.id,
  }));
}

function replaceSeat(seats: readonly FapFapSeat[], index: number, seat: FapFapSeat): FapFapSeat[] {
  return seats.map((s, i) => (i === index ? seat : s));
}

function replaceCurrentTrick(state: FapFapState, trick: Trick): Trick[] {
  return [...state.tricks.slice(0, -1), trick];
}

function applyAction(state: FapFapState, player: PlayerId, action: FapFapAction): FapFapState {
  const trick = currentTrick(state);
  if (trick === null || state.turn === null) {
    throw new Error("La manche est terminée.");
  }
  const index = state.seats.findIndex((seat) => seat.id === player);
  if (index === -1) {
    throw new Error(`Le joueur ${player} ne fait pas partie de la manche.`);
  }
  const seat = state.seats[index];
  const isTurn = index === state.turn;

  switch (action.type) {
    case "play": {
      if (!isTurn) throw new Error(`Ce n'est pas au tour de ${player} de jouer.`);
      const card = allowedCards(remainingHand(state, seat), ledSuitOf(trick)).find(
        (c) => c.id === action.cardId,
      );
      if (card === undefined) {
        throw new Error("Cette carte ne respecte pas la règle du motif demandé.");
      }
      const played: Trick = { ...trick, plays: [...trick.plays, { playerId: player, card }] };
      const next = { ...state, tricks: replaceCurrentTrick(state, played) };
      // Kora de départ : la manche s'arrête aussitôt (A.4.4). Le Kora de fin,
      // lui, se constate une fois le cinquième pli joué (closeTrick).
      if (played.number === 1 && played.plays.length === 1 && isKora(next, played, index)) {
        return finishWithKora(next, player, "kora_start");
      }
      return advance(next);
    }
    case "timeout": {
      if (!isTurn)
        throw new Error(`Ce n'est pas au tour de ${player} : son temps ne peut pas s'écouler.`);
      // Écarté du reste de la manche, sans carte jouée (section 10).
      return advance({
        ...state,
        seats: replaceSeat(state.seats, index, { ...seat, excluded: true }),
      });
    }
    case "leave": {
      if (seat.left) throw new Error(`Le joueur ${player} a déjà quitté la table.`);
      const seats = replaceSeat(state.seats, index, { ...seat, excluded: true, left: true });
      return isTurn ? advance({ ...state, seats }) : settleIfComplete({ ...state, seats });
    }
  }
}

// Kora (section 9) : le joueur qui peut le faire ouvre le pli avec le 3 d'un
// motif, et aucun autre joueur ne possède ce motif. On regarde les cartes
// possédées, y compris celles d'un joueur écarté, qui annulent le Kora.
function isKora(state: FapFapState, trick: Trick, leaderIndex: number): boolean {
  const rightfulOpenerId =
    trick.number === 1 ? state.seats[0].id : (state.tricks[trick.number - 2]?.winnerId ?? null);
  if (!state.config.koraEnabled || !koraPossibleFor(trick.number, trick.leaderId, rightfulOpenerId))
    return false;
  const lead = trick.plays[0].card;
  if (lead.rank !== "3") return false;
  return !state.seats.some(
    (seat, i) => i !== leaderIndex && remainingHand(state, seat).some((c) => c.suit === lead.suit),
  );
}

function forfeitedOf(state: FapFapState): PlayerId[] {
  return state.seats.filter((seat) => seat.excluded).map((seat) => seat.id);
}

function finishWithKora(
  state: FapFapState,
  winner: PlayerId,
  reason: "kora_start" | "kora_end",
): FapFapState {
  // Chaque perdant paie le double ; le moteur l'annonce sans rien prélever.
  return {
    ...state,
    phase: "finished",
    turn: null,
    result: {
      outcome: "win",
      players: [winner],
      stakeMultiplier: 2,
      reason,
      claim: null,
      forfeited: forfeitedOf(state),
      // Le 3 qui a ouvert le pli du Kora : le dernier pli joué.
      winningCardIds: [state.tricks[state.tricks.length - 1].plays[0].card.id],
    },
  };
}

// Tous les joueurs écartés : la manche est annulée et chacun reprend sa mise,
// sans commission, comme dans Tia 21 (A.4.9). Personne n'est classé perdant.
function allExcluded(state: FapFapState): boolean {
  return state.seats.every((seat) => seat.excluded);
}

function cancelled(state: FapFapState): FapFapState {
  return {
    ...state,
    phase: "finished",
    turn: null,
    result: {
      outcome: "void",
      players: [],
      stakeMultiplier: 1,
      reason: "cancelled",
      claim: null,
      forfeited: [],
      winningCardIds: [],
    },
  };
}

// Joueur suivant dans le pli en cours, ou fin du pli quand tous les joueurs
// encore en jeu ont posé une carte.
function advance(state: FapFapState): FapFapState {
  if (allExcluded(state)) return cancelled(state);
  const trick = currentTrick(state)!;
  const leaderIndex = state.seats.findIndex((seat) => seat.id === trick.leaderId);
  const playedIds = new Set(trick.plays.map((play) => play.playerId));
  for (let step = 0; step < state.seats.length; step++) {
    const index = (leaderIndex + step) % state.seats.length;
    const seat = state.seats[index];
    if (!seat.excluded && !playedIds.has(seat.id)) {
      // Personne n'a encore ouvert : celui qui doit jouer ouvre le pli.
      return trick.plays.length === 0
        ? {
            ...state,
            turn: index,
            tricks: replaceCurrentTrick(state, { ...trick, leaderId: seat.id }),
          }
        : { ...state, turn: index };
    }
  }
  return closeTrick(state);
}

// Un départ hors de son tour peut compléter le pli en cours.
function settleIfComplete(state: FapFapState): FapFapState {
  if (allExcluded(state)) return cancelled(state);
  const trick = currentTrick(state)!;
  const playedIds = new Set(trick.plays.map((play) => play.playerId));
  const waiting = state.seats.some((seat) => !seat.excluded && !playedIds.has(seat.id));
  return waiting ? state : closeTrick(state);
}

function closeTrick(state: FapFapState): FapFapState {
  const trick = currentTrick(state)!;
  const leaderIndex = state.seats.findIndex((seat) => seat.id === trick.leaderId);
  const winnerId = trickWinner(trick, state.seats, leaderIndex);
  const closed: Trick = { ...trick, winnerId };
  const tricks = replaceCurrentTrick(state, closed);

  if (trick.number === TRICK_COUNT) {
    const done = { ...state, tricks };
    // Kora de fin : la possession du motif se juge à l'ouverture du pli, avant
    // que les autres aient posé leur dernière carte.
    const atOpening = {
      ...state,
      tricks: replaceCurrentTrick(state, { ...trick, plays: trick.plays.slice(0, 1) }),
    };
    if (winnerId === trick.leaderId && isKora(atOpening, trick, leaderIndex)) {
      return finishWithKora(done, winnerId, "kora_end");
    }
    return {
      ...done,
      phase: "finished",
      turn: null,
      result: {
        outcome: "win",
        players: [winnerId],
        stakeMultiplier: 1,
        reason: "last_trick",
        claim: null,
        forfeited: forfeitedOf(state),
        // La carte qui a pris le cinquième pli.
        winningCardIds: trick.plays
          .filter((play) => play.playerId === winnerId)
          .map((play) => play.card.id),
      },
    };
  }

  // Le gagnant du pli prend le contrôle et ouvre le suivant (A.3.2). S'il est
  // écarté entre-temps, advance trouve son remplaçant.
  const next: Trick = { number: trick.number + 1, leaderId: winnerId, plays: [], winnerId: null };
  const winnerIndex = state.seats.findIndex((seat) => seat.id === winnerId);
  const leaderTurn = substituteLeader(state.seats, winnerIndex);
  return advance({ ...state, tricks: [...tricks, next], turn: leaderTurn });
}

// ---------- Vue d'un joueur ----------

function viewFor(state: FapFapState, player: PlayerId): FapFapView {
  const revealAll = state.phase === "finished";
  const seats = state.seats.map<FapFapSeatView>((seat) => {
    const hand = remainingHand(state, seat);
    return {
      id: seat.id,
      hand: revealAll || seat.id === player ? hand : null,
      handCount: hand.length,
      excluded: seat.excluded,
      left: seat.left,
    };
  });
  const trick = currentTrick(state);
  return {
    gameId: "fapfap",
    me: player,
    koraEnabled: state.config.koraEnabled,
    firstPlayerId: state.seats[0].id,
    phase: state.phase,
    currentPlayerId: state.turn === null ? null : state.seats[state.turn].id,
    seats,
    tricks: state.tricks.map((t) => ({ ...t, plays: [...t.plays] })),
    ledSuit: ledSuitOf(trick),
    result: state.result,
  };
}

// ---------- Fin de manche ----------

function isFinished(state: FapFapState): boolean {
  return state.phase === "finished";
}

function computeResult(state: FapFapState): FapFapResult {
  if (state.result === null) throw new Error("La manche n'est pas terminée.");
  return state.result;
}

export const fapfapEngine: CardGameEngine<
  FapFapState,
  FapFapAction,
  FapFapView,
  FapFapConfig,
  FapFapResult
> = {
  gameId: "fapfap",
  createGame,
  legalActions,
  applyAction,
  viewFor,
  isFinished,
  computeResult,
};
