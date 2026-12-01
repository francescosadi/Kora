import { EBO_ID, PLAYER_ID } from '../../shared/daily';
import type { FapFapCard, Suit } from '../../shared/engine/fapfap/src/index';
import { useI18n } from '../i18n/context';

// Les noms à l'écran : joueurs, enseignes et cartes, dans la langue choisie.
export function useNames() {
  const { t } = useI18n();
  return {
    player: (id: string) =>
      id === PLAYER_ID
        ? t('players.you')
        : id === EBO_ID
          ? t('players.ebo')
          : t('players.nana'),
    suit: (suit: Suit) => t(`cards.suits.${suit}`),
    card: (card: FapFapCard) =>
      t('cards.label', {
        rank: card.rank,
        suit: t(`cards.suits.${card.suit}`),
      }),
  };
}
