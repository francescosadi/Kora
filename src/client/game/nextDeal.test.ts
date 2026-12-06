import { describe, expect, it } from 'vitest';
import { formatCountdown, nextDealAt } from './nextDeal';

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
