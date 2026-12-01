// Le jeu commun de 54 cartes, dont chaque jeu de la plateforme tire son paquet :
// Tia 21 (35 cartes), FapFap (31) et le Tcheck (les 54).
// Les valeurs de calcul (l'As vaut 11 dans Tia 21, par exemple) et la
// composition des paquets appartiennent à chaque jeu, pas au cœur.

// Noms techniques des enseignes. L'affichage peut les renommer selon le jeu :
// dans FapFap, le cœur s'appelle Koubi et le carreau Zing.
export type Suit = "spades" | "hearts" | "diamonds" | "clubs";

export const SUITS: readonly Suit[] = ["spades", "hearts", "diamonds", "clubs"];

// Tous les rangs d'un jeu de 52 cartes. Chaque jeu n'en utilise qu'une partie :
// Tia 21 va du 3 au 10 plus l'As, FapFap du 3 au 10, le Tcheck les utilise tous.
export type Rank = "A" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "J" | "Q" | "K";

export const RANKS: readonly Rank[] = [
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
  "A",
];

// Rouge ou noir : la couleur d'une enseigne, et celle d'un Joker, qui n'a pas
// d'enseigne. Le Tcheck s'en sert (un Joker rouge se pose sur du cœur ou du
// carreau), et l'affichage aussi.
export type CardColor = "red" | "black";

export const JOKER_COLORS: readonly CardColor[] = ["red", "black"];

export interface SuitedCard {
  // Identifiant stable, unique dans un paquet : c'est lui que les actions citent.
  readonly id: string;
  readonly rank: Rank;
  readonly suit: Suit;
}

export interface JokerCard {
  readonly id: string;
  readonly joker: CardColor;
}

export type StandardCard = SuitedCard | JokerCard;

export function cardId(rank: Rank, suit: Suit): string {
  return `${rank}-${suit}`;
}

export function jokerId(color: CardColor): string {
  return `joker-${color}`;
}

export function isJoker(card: StandardCard): card is JokerCard {
  return "joker" in card;
}

export function suitColor(suit: Suit): CardColor {
  return suit === "hearts" || suit === "diamonds" ? "red" : "black";
}

export function cardColor(card: StandardCard): CardColor {
  return isJoker(card) ? card.joker : suitColor(card.suit);
}

// Les 54 cartes, dans un ordre fixe : enseigne par enseigne, du 2 à l'As, puis
// le Joker rouge et le Joker noir. Le mélange est l'affaire de chaque jeu.
export function createStandardDeck(): StandardCard[] {
  const deck: StandardCard[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: cardId(rank, suit), rank, suit });
    }
  }
  for (const color of JOKER_COLORS) {
    deck.push({ id: jokerId(color), joker: color });
  }
  return deck;
}

// Les cartes à enseigne du jeu commun, pour les jeux qui n'utilisent pas les Jokers.
export function standardSuitedCards(): SuitedCard[] {
  return createStandardDeck().filter((card): card is SuitedCard => !isJoker(card));
}
