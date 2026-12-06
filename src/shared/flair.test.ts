import { describe, expect, it } from 'vitest';
import { FLAIR_ROAD, flairFor } from './flair';

describe('la route de Loum à Kribi', () => {
  it('part de Loum à 0 victoire et monte strictement jusqu’à Kribi', () => {
    expect(FLAIR_ROAD[0]).toEqual({ city: 'Loum', wins: 0 });
    expect(FLAIR_ROAD[FLAIR_ROAD.length - 1]?.city).toBe('Kribi');
    for (let i = 1; i < FLAIR_ROAD.length; i++) {
      expect(FLAIR_ROAD[i]?.wins ?? 0).toBeGreaterThan(
        FLAIR_ROAD[i - 1]?.wins ?? 0
      );
    }
    expect(new Set(FLAIR_ROAD.map((s) => s.city)).size).toBe(FLAIR_ROAD.length);
  });

  it('donne la ville atteinte, la suivante et les victoires qui manquent', () => {
    expect(flairFor(0)).toEqual({
      city: 'Loum',
      next: { city: 'Nkongsamba', wins: 3, remaining: 3 },
      progress: 0,
    });
    expect(flairFor(2).next?.remaining).toBe(1);
    expect(flairFor(3).city).toBe('Nkongsamba');
    expect(flairFor(16)).toMatchObject({
      city: 'Dschang',
      next: { city: 'Bamenda', remaining: 4 },
      progress: 0.5,
    });
    expect(flairFor(129).city).toBe('Douala');
  });

  it('s’arrête à Kribi, et ignore un nombre négatif', () => {
    expect(flairFor(130)).toEqual({ city: 'Kribi', next: null, progress: 1 });
    expect(flairFor(999).city).toBe('Kribi');
    expect(flairFor(-4).city).toBe('Loum');
  });
});
