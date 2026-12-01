// Les bots de FapFap, un par niveau de difficulté. Leur seule décision
// est la carte à jouer : les revendications se constatent seules à la
// distribution, et le Kora se joue en ouvrant un pli avec un 3 (section 9).
//
// Ils ne reçoivent que viewFor et legalActions, comme tous les bots
// (contrat Bot), et ne renvoient qu'un coup de cette liste.

import type { Rng } from "../../../engine/core/src/random";
import {
  TRICK_COUNT,
  fapfapEngine,
  type FapFapAction,
  type FapFapCard,
  type FapFapSeat,
  type FapFapState,
  type FapFapView,
} from "../../../engine/fapfap/src/index";
import type { Bot, BotLevel } from "../bot";
import { knowledgeFromView, type FapFapKnowledge } from "./knowledge";

function playable(legal: readonly FapFapAction[], hand: readonly FapFapCard[]) {
  return legal.flatMap((action) => {
    if (action.type !== "play") return [];
    const card = hand.find((c) => c.id === action.cardId);
    return card === undefined ? [] : [{ action: action, card }];
  });
}

type Option = ReturnType<typeof playable>[number];

const lowest = (options: readonly Option[]) =>
  options.reduce((best, o) => (o.card.value < best.card.value ? o : best));
const highest = (options: readonly Option[]) =>
  options.reduce((best, o) => (o.card.value > best.card.value ? o : best));

function noMoves(): Promise<never> {
  return Promise.reject(new Error("Aucun coup autorise : le bot ne devrait pas etre sollicite."));
}

// ---------- Facile ----------

// Un coup sur trois au hasard ; sinon la carte la plus faible, sans calcul.
const EASY_RANDOM_OUT_OF_TEN = 3;

export function createFapFapEasyBot(rng: Rng): Bot<FapFapView, FapFapAction> {
  return {
    level: "facile",
    chooseAction(view, legal) {
      const options = playable(legal, knowledgeFromView(view).hand);
      if (options.length === 0) return noMoves();
      if (rng.nextInt(10) < EASY_RANDOM_OUT_OF_TEN) {
        return Promise.resolve(options[rng.nextInt(options.length)].action);
      }
      return Promise.resolve(lowest(options).action);
    },
  };
}

// ---------- Moyen ----------

// La conduite raisonnable d'un joueur qui connaît la règle :
// - seul le cinquième pli gagne la manche : il garde ses fortes cartes et se
//   défausse des faibles pendant les trois premiers plis ;
// - au quatrième, il cherche le contrôle, pour ouvrir le dernier pli ;
// - il tente le Kora quand il en a le droit : au premier pli, il ouvre avec un
//   3 (celui dont le motif a le moins de cartes encore cachées) ; au
//   quatrième, il garde son 3 pour ouvrir le cinquième.
// Le bot difficile s'en sert aussi pour jouer les coups de ses simulations.
export function mediumChoice(
  view: FapFapView,
  k: FapFapKnowledge,
  options: readonly Option[],
): Option {
  const trick = view.tricks[view.tricks.length - 1];
  const plays = trick?.plays ?? [];
  const leading = plays.length === 0;
  const threes = options.filter((o) => o.card.rank === "3");

  if (leading) {
    if (
      view.koraEnabled &&
      k.trickNumber === 1 &&
      view.firstPlayerId === view.me &&
      threes.length > 0
    ) {
      const hiddenOfSuit = (o: Option) => k.unseen.filter((c) => c.suit === o.card.suit).length;
      return threes.reduce((best, o) => (hiddenOfSuit(o) < hiddenOfSuit(best) ? o : best));
    }
    if (k.trickNumber === TRICK_COUNT - 1) {
      // Garder le 3 pour un Kora de fin, sinon ouvrir fort pour garder la main.
      const keepThree = view.koraEnabled && threes.length > 0 && options.length > 1;
      const candidates = keepThree ? options.filter((o) => o.card.rank !== "3") : options;
      return highest(candidates.length > 0 ? candidates : options);
    }
    return lowest(options);
  }

  const led = plays[0].card.suit;
  const best = plays
    .filter((p) => p.card.suit === led)
    .reduce((top, p) => (p.card.value > top.card.value ? p : top));
  const winners = options.filter((o) => o.card.suit === led && o.card.value > best.card.value);
  if (k.trickNumber >= TRICK_COUNT - 1 && winners.length > 0) return lowest(winners);
  return lowest(options);
}

// Part des coups où le bot moyen se trompe, sur 100 : il reste battable.
const MEDIUM_ERROR_PERCENT = 10;

export function createFapFapMediumBot(
  rng: Rng,
  errorPercent = MEDIUM_ERROR_PERCENT,
): Bot<FapFapView, FapFapAction> {
  return {
    level: "moyen",
    chooseAction(view, legal) {
      const k = knowledgeFromView(view);
      const options = playable(legal, k.hand);
      if (options.length === 0) return noMoves();
      if (options.length > 1 && rng.nextInt(100) < errorPercent) {
        return Promise.resolve(options[rng.nextInt(options.length)].action);
      }
      return Promise.resolve(mediumChoice(view, k, options).action);
    },
  };
}

// ---------- Difficile ----------

export interface FapFapHardOptions {
  // Donnes tirées pour chaque coup possible.
  readonly samples?: number;
  // Ajout de Kora. Rend la main à l'interface pendant le calcul, qui peut
  // dépasser la seconde à 120 donnes : l'écran ne se fige pas. Les donnes
  // sont toutes tirées avant la première pause, si bien que le hasard
  // consommé, et donc le coup choisi, restent les mêmes avec ou sans pauses.
  readonly yieldToUi?: () => Promise<void>;
  // Durée de calcul d'une tranche, en millisecondes, avant une pause.
  readonly sliceMs?: number;
}

const HARD_SAMPLES = 60;
const HARD_SLICE_MS = 12;

// Une donne possible des cartes cachées, cohérente avec la table : chaque
// joueur reçoit autant de cartes qu'il en tient, jamais d'un motif qu'il n'a
// pas fourni. Le reste forme le paquet non distribué.
function sampleState(view: FapFapView, k: FapFapKnowledge, rng: Rng): FapFapState {
  const others = view.seats.filter((seat) => seat.id !== view.me);
  let hidden: Map<string, FapFapCard[]> | null = null;
  let pool: FapFapCard[] = [];
  for (let attempt = 0; attempt < 20 && hidden === null; attempt++) {
    pool = rng.shuffle([...k.unseen]);
    const dealt = new Map<string, FapFapCard[]>();
    let ok = true;
    for (const seat of others) {
      const voids = attempt < 19 ? k.voids.get(seat.id) : undefined;
      const cards: FapFapCard[] = [];
      for (let i = 0; i < pool.length && cards.length < seat.handCount;) {
        if (voids?.has(pool[i].suit) === true) i++;
        else cards.push(...pool.splice(i, 1));
      }
      if (cards.length < seat.handCount) ok = false;
      dealt.set(seat.id, cards);
    }
    if (ok) hidden = dealt;
  }
  const seats = view.seats.map<FapFapSeat>((seat) => {
    const played = view.tricks.flatMap((t) =>
      t.plays.filter((p) => p.playerId === seat.id).map((p) => p.card),
    );
    const remaining = seat.id === view.me ? k.hand : (hidden?.get(seat.id) ?? []);
    return {
      id: seat.id,
      hand: [...played, ...remaining],
      excluded: seat.excluded,
      left: seat.left,
    };
  });
  return {
    config: { gameId: "fapfap", koraEnabled: view.koraEnabled },
    seats,
    undealt: pool,
    phase: "tricks",
    tricks: view.tricks,
    turn: seats.findIndex((seat) => seat.id === view.me),
    result: null,
  };
}

// Score du joueur à la fin d'une donne simulée : +1 s'il gagne, -1 s'il
// perd, et un Kora compte double.
function payoff(state: FapFapState, me: string): number {
  const result = state.result;
  if (result === null || result.outcome !== "win") return 0;
  return result.players.includes(me) ? result.stakeMultiplier : -result.stakeMultiplier;
}

function playOut(state: FapFapState): FapFapState {
  let current = state;
  for (let guard = 0; !fapfapEngine.isFinished(current) && guard < 40; guard++) {
    const id = current.seats[current.turn!].id;
    const view = fapfapEngine.viewFor(current, id);
    const k = knowledgeFromView(view);
    const options = playable(fapfapEngine.legalActions(current, id), k.hand);
    current = fapfapEngine.applyAction(current, id, mediumChoice(view, k, options).action);
  }
  return current;
}

export function createFapFapHardBot(
  rng: Rng,
  options: FapFapHardOptions = {},
): Bot<FapFapView, FapFapAction> {
  const samples = options.samples ?? HARD_SAMPLES;
  const { yieldToUi } = options;
  const sliceMs = options.sliceMs ?? HARD_SLICE_MS;
  return {
    level: "difficile",
    async chooseAction(view, legal) {
      const k = knowledgeFromView(view);
      const moves = playable(legal, k.hand);
      if (moves.length === 0) return noMoves();
      if (moves.length === 1) return moves[0].action;
      // Les mêmes donnes pour chaque coup : la comparaison n'est pas faussée
      // par le hasard du tirage.
      let sliceStart = Date.now();
      const deals: FapFapState[] = [];
      while (deals.length < samples) {
        deals.push(sampleState(view, k, rng));
        if (yieldToUi !== undefined && Date.now() - sliceStart >= sliceMs) {
          await yieldToUi();
          sliceStart = Date.now();
        }
      }
      let bestMove = moves[0];
      let bestScore = -Infinity;
      for (const move of moves) {
        let score = 0;
        for (const deal of deals) {
          score += payoff(playOut(fapfapEngine.applyAction(deal, view.me, move.action)), view.me);
          if (yieldToUi !== undefined && Date.now() - sliceStart >= sliceMs) {
            await yieldToUi();
            sliceStart = Date.now();
          }
        }
        if (score > bestScore) {
          bestScore = score;
          bestMove = move;
        }
      }
      return bestMove.action;
    },
  };
}

// ---------- Un bot par niveau ----------

export function createFapFapBot(
  level: BotLevel,
  rng: Rng,
  hard: FapFapHardOptions = {},
): Bot<FapFapView, FapFapAction> {
  switch (level) {
    case "facile":
      return createFapFapEasyBot(rng);
    case "moyen":
      return createFapFapMediumBot(rng);
    case "difficile":
      return createFapFapHardBot(rng, hard);
  }
}
