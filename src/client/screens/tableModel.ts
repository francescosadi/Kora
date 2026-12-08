// Ce que l'écran Table affiche, tiré de la vue du joueur. Rien ici ne lit
// l'état complet du moteur : seulement ce que le joueur a le droit de voir.

import type {
  FapFapCard,
  FapFapView,
  Suit,
  Trick,
  TrickPlay,
} from '../../shared/engine/fapfap/src/index';

// Ordre d'affichage de la main : les couleurs alternent, rouge et noir.
const SUIT_ORDER: readonly Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'];

export function sortHand(hand: readonly FapFapCard[]): FapFapCard[] {
  return [...hand].sort(
    (a, b) =>
      SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit) ||
      a.value - b.value
  );
}

// Le pli à montrer sur le tapis : celui qui vient de se terminer, sinon le
// pli en cours, sinon le dernier pli joué une fois la manche finie.
export function displayedTrick(
  view: FapFapView,
  shownTrick: Trick | null
): Trick | null {
  return shownTrick ?? view.tricks[view.tricks.length - 1] ?? null;
}

// Les places du pli, dans l'ordre du jeu à partir de celui qui l'ouvre.
export function trickSlots(
  view: FapFapView,
  trick: Trick
): { readonly playerId: string; readonly play: TrickPlay | undefined }[] {
  const start = Math.max(
    0,
    view.seats.findIndex((seat) => seat.id === trick.leaderId)
  );
  const ordered = [...view.seats.slice(start), ...view.seats.slice(0, start)];
  return ordered.map((seat) => ({
    playerId: seat.id,
    play: trick.plays.find((play) => play.playerId === seat.id),
  }));
}

// La carte qui tient le pli : la plus forte du motif demandé.
export function controllingPlay(trick: Trick): TrickPlay | null {
  const led = trick.plays[0]?.card.suit;
  if (led === undefined) return null;
  return trick.plays
    .filter((play) => play.card.suit === led)
    .reduce<TrickPlay | null>(
      (best, play) =>
        best === null || play.card.value > best.card.value ? play : best,
      null
    );
}

// La pile d'un joueur : toutes les cartes qu'il a jouées, dans l'ordre des
// plis, jusqu'au pli affiché. Les plis d'après (déjà ouverts par le moteur
// pendant que le pli fermé reste à l'écran) ne sont pas encore montrés.
export type Pile = {
  readonly cards: readonly FapFapCard[];
  // La carte du dessus appartient au pli affiché.
  readonly topIsCurrent: boolean;
  // Le pli affiché attend encore la carte de ce joueur.
  readonly waiting: boolean;
};

export function pileOf(
  view: FapFapView,
  displayed: Trick | null,
  playerId: string
): Pile {
  if (displayed === null)
    return { cards: [], topIsCurrent: false, waiting: false };
  const cards = view.tricks
    .filter((trick) => trick.number <= displayed.number)
    .sort((a, b) => a.number - b.number)
    .flatMap((trick) =>
      trick.plays
        .filter((play) => play.playerId === playerId)
        .map((play) => play.card)
    );
  const mine = displayed.plays.some((play) => play.playerId === playerId);
  return {
    cards,
    topIsCurrent: mine,
    waiting: !mine && displayed.winnerId === null,
  };
}

export function tricksWonBy(view: FapFapView, playerId: string): number {
  return view.tricks.filter((trick) => trick.winnerId === playerId).length;
}

export function tricksPlayed(view: FapFapView): number {
  return view.tricks.filter((trick) => trick.winnerId !== null).length;
}

// Le facteur qui fait tenir la table dans la hauteur disponible : 1 quand
// elle tient, moins de 1 quand elle dépasse. Une mesure absente ou nulle
// laisse la table à sa taille.
export function fitScale(available: number, needed: number): number {
  if (!(available > 0) || !(needed > 0)) return 1;
  return Math.min(1, available / needed);
}
