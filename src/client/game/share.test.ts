import { describe, expect, it } from 'vitest';
import type { DayResult } from '../../shared/api';
import { createFapFapDeck } from '../../shared/engine/fapfap/src/index';
import { translate } from '../i18n/core';
import { formatCountdown, nextDealAt } from './nextDeal';
import { shareText, trickMarks } from './share';

const DECK = createFapFapDeck();

function result(over: Partial<DayResult>): DayResult {
  return {
    dayKey: '2026-12-01',
    won: true,
    reason: 'last_trick',
    winnerId: 'player',
    points: 1,
    finishedAt: 0,
    moves: DECK.slice(0, 5).map((card) => card.id),
    tricks: [
      { number: 1, won: true },
      { number: 2, won: false },
      { number: 3, won: true },
      { number: 4, won: true },
      { number: 5, won: true },
    ],
    ...over,
  };
}

describe('le texte de partage', () => {
  it('suit la forme demandée, en anglais et en français', () => {
    const input = { dayKey: '2026-12-01', tier: 2 as const, streak: 5 };
    expect(shareText('en', { ...input, result: result({}) })).toBe(
      'Kora · Tue 1 Dec · easy · Won on the last trick · 5-day streak\nW L W W W\nCan you beat Ebo and Nana?'
    );
    expect(shareText('fr', { ...input, result: result({}) })).toBe(
      'Kora · Mar. 1 déc. · facile · Gagné au dernier pli · série de 5 jours\nG P G G G\nSauras-tu battre Ebo et Nana ?'
    );
  });

  it('dit qui a gagné, et laisse un tiret pour les plis non joués', () => {
    const lost = result({
      won: false,
      winnerId: 'nana',
      reason: 'kora_end',
      points: 0,
      tricks: [
        { number: 1, won: false },
        { number: 2, won: false },
        { number: 3, won: true },
      ],
    });
    expect(trickMarks(lost)).toEqual(['lost', 'lost', 'won', 'none', 'none']);
    expect(
      shareText('en', {
        dayKey: '2026-12-06',
        tier: 7,
        streak: 1,
        result: lost,
      })
    ).toBe(
      'Kora · Sun 6 Dec · fearsome · Lost to Nana · 1-day streak\nL L W - -\nCan you beat Ebo and Nana?'
    );
  });

  it('ne contient jamais l’identifiant, le rang ou le nom d’une carte', () => {
    const reasons = [
      'last_trick',
      'kora_start',
      'kora_end',
      'claim',
      'reboxe',
      'cancelled',
    ] as const;
    for (const lang of ['en', 'fr'] as const) {
      const suits = ['spades', 'hearts', 'diamonds', 'clubs'] as const;
      const suitNames = suits.map((suit) =>
        translate(lang, `cards.suits.${suit}`).toLowerCase()
      );
      for (const reason of reasons) {
        for (const won of [true, false]) {
          for (let start = 0; start + 5 <= DECK.length; start += 5) {
            const moves = DECK.slice(start, start + 5).map((card) => card.id);
            const text = shareText(lang, {
              dayKey: '2026-12-03',
              tier: 4,
              streak: 12,
              result: result({
                won,
                reason,
                winnerId: won ? 'player' : 'ebo',
                moves,
              }),
            });
            for (const card of DECK) expect(text).not.toContain(card.id);
            for (const suit of suits) expect(text).not.toContain(suit);
            for (const name of suitNames)
              expect(text.toLowerCase()).not.toContain(name);
            // Aucun chiffre de carte : seuls la date et la série en ont.
            const digits = text
              .replace('3', '')
              .replace('12', '')
              .match(/\d+/g);
            expect(digits).toBeNull();
            expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
          }
        }
      }
    }
  });
});

describe('la prochaine donne', () => {
  it('arrive à minuit UTC, avec un compte à rebours', () => {
    const now = Date.parse('2026-12-01T20:47:55Z');
    expect(new Date(nextDealAt(now)).toISOString()).toBe(
      '2026-12-02T00:00:00.000Z'
    );
    expect(formatCountdown(nextDealAt(now) - now)).toBe('03:12:05');
    expect(formatCountdown(-5)).toBe('00:00:00');
  });
});
