// Le contrat que chaque jeu de la plateforme implémente (docs/ARCHITECTURE.md, section 4).
// Le serveur, l'application et les bots ne connaissent que lui : ajouter un jeu
// ne demande de toucher à aucun d'eux.

export type PlayerId = string;

// Options communes à toutes les tables. Chaque jeu étend ce type avec les
// siennes (le Kora et la règle d'égalité pour Tia 21, par exemple). La
// configuration est figée au démarrage de la partie.
export interface TableConfig {
  readonly gameId: string;
}

// Ce que le moteur déclare en fin de manche, sans jamais appliquer lui-même
// l'effet économique : c'est la couche économie qui prélève, rembourse ou double.
export interface GameResult {
  // "win" : un ou plusieurs gagnants désignés.
  // "tie" : égalité, réglée par la table (doublure ou remboursement dans Tia 21).
  // "void" : donne annulée sans gagnant ni règlement (la reboxe de FapFap).
  readonly outcome: "win" | "tie" | "void";
  // Gagnants pour "win", joueurs à égalité pour "tie", vide pour "void".
  readonly players: readonly PlayerId[];
  // Multiple de la mise payé par chaque perdant : 2 pour un Kora, 1 sinon.
  readonly stakeMultiplier: number;
  // Les cartes qui ont fait gagner, que la table met en avant en fin de
  // manche (identifiants). Vide quand aucune carte n'en est la cause : donne
  // annulée, victoire sur un départ.
  readonly winningCardIds: readonly string[];
}

export interface CardGameEngine<
  State,
  Action,
  View,
  Config extends TableConfig = TableConfig,
  Result extends GameResult = GameResult,
> {
  readonly gameId: string;

  // La graine rend la distribution rejouable : même graine, même partie.
  // Pour une vraie partie, elle vient du générateur cryptographique du système
  // (voir createSeed dans random.ts), jamais de Math.random.
  createGame(config: Config, players: readonly PlayerId[], seed: string): State;

  // Ce que ce joueur a le droit de faire maintenant, et rien d'autre.
  legalActions(state: State, player: PlayerId): Action[];

  // On suppose l'action déjà validée par legalActions.
  // Fonction pure : elle renvoie un nouvel état sans modifier l'ancien.
  applyAction(state: State, player: PlayerId, action: Action): State;

  // Uniquement ce que ce joueur peut voir. C'est la seule porte d'accès à
  // l'état pour le client et pour les bots, jamais l'état complet.
  viewFor(state: State, player: PlayerId): View;

  isFinished(state: State): boolean;
  computeResult(state: State): Result;
}
