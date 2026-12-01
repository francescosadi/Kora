// Le contrat d'un adversaire du mode entraînement (docs/ARCHITECTURE.md, section 5.3).
// Un bot reçoit exactement ce qu'un humain verrait à sa place (viewFor), plus
// la liste des coups autorisés (legalActions). Il n'a accès à rien d'autre, et
// il doit toujours renvoyer l'un des coups de cette liste.

export type BotLevel = "facile" | "moyen" | "difficile";

export interface Bot<View, Action> {
  readonly level: BotLevel;

  // budgetMs : le temps de réflexion qu'on lui accorde. Sur un téléphone
  // modeste, on préfère un bot un peu moins fort à une interface qui se fige.
  chooseAction(view: View, legal: readonly Action[], budgetMs: number): Promise<Action>;
}
