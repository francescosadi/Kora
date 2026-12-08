import { describe, expect, it } from 'vitest';
import {
  createDailyDeal,
  EBO_ID,
  NANA_ID,
  PLAYER_ID,
} from '../../shared/daily';
import { createDailyGame } from '../game/dailyGame';
import { displayedTrick, fitScale, pileOf } from './tableModel';

const SEATS = [PLAYER_ID, EBO_ID, NANA_ID];
const instant = () => Promise.resolve();
const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('les piles de cartes jouées', () => {
  it('gardent chaque carte jouée, dans l’ordre des plis, la carte du pli affiché au-dessus', async () => {
    for (const day of ['2026-12-01', '2026-12-04', '2026-12-06']) {
      const game = createDailyGame(createDailyDeal(day), {
        wait: instant,
        yieldToUi: instant,
        trickPauseMs: 0,
      });
      game.start();
      for (let guard = 0; guard < 10_000; guard++) {
        const snapshot = game.getSnapshot();
        const shown = displayedTrick(snapshot.view, snapshot.shownTrick);
        for (const id of SEATS) {
          const pile = pileOf(snapshot.view, shown, id);
          const expected = snapshot.view.tricks
            .filter((trick) => shown !== null && trick.number <= shown.number)
            .flatMap((trick) =>
              trick.plays.filter((p) => p.playerId === id).map((p) => p.card.id)
            );
          expect(pile.cards.map((card) => card.id)).toEqual(expected);
          expect(pile.cards.length).toBeLessThanOrEqual(5);
          const current = shown?.plays.find((p) => p.playerId === id);
          if (pile.topIsCurrent)
            expect(pile.cards[pile.cards.length - 1]?.id).toBe(
              current?.card.id
            );
          expect(pile.waiting && pile.topIsCurrent).toBe(false);
        }
        if (snapshot.view.phase === 'finished' && snapshot.shownTrick === null)
          break;
        const first = snapshot.legalCardIds[0];
        if (first !== undefined) game.play(first);
        await nextTask();
      }
      const end = game.getSnapshot();
      const last = displayedTrick(end.view, end.shownTrick);
      const total = SEATS.reduce(
        (sum, id) => sum + pileOf(end.view, last, id).cards.length,
        0
      );
      const plays = end.view.tricks.reduce((n, t) => n + t.plays.length, 0);
      expect(total).toBe(plays);
    }
  });

  it('sont vides avant le premier coup', () => {
    const deal = createDailyDeal('2026-12-02');
    const game = createDailyGame(deal, {
      wait: instant,
      yieldToUi: instant,
      trickPauseMs: 0,
    });
    const { view } = game.getSnapshot();
    expect(pileOf(view, null, PLAYER_ID)).toEqual({
      cards: [],
      topIsCurrent: false,
      waiting: false,
    });
  });
});

describe('fitScale', () => {
  it('laisse la table à sa taille quand elle tient', () => {
    expect(fitScale(844, 806)).toBe(1);
    expect(fitScale(806, 806)).toBe(1);
  });

  it('réduit la table juste assez pour qu’elle tienne', () => {
    expect(fitScale(680, 800)).toBeCloseTo(0.85);
    expect(806 * fitScale(650, 806)).toBeCloseTo(650);
  });

  it('ne réduit rien sans mesure', () => {
    expect(fitScale(0, 806)).toBe(1);
    expect(fitScale(700, 0)).toBe(1);
    expect(fitScale(Number.NaN, 806)).toBe(1);
  });
});
