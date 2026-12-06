import { describe, expect, it } from 'vitest';
import { postDailyIfMissing } from './dailyPost';
import { keys } from './redis';
import { createMemoryStore } from './testing/memoryStore';

const at = (iso: string) => new Date(iso);

describe('le post quotidien', () => {
  it('publie un seul post par jour, nommé avec la date et le niveau', async () => {
    const store = createMemoryStore();
    const titles: string[] = [];
    const submit = async (title: string) => {
      titles.push(title);
      return `t3_${titles.length}`;
    };

    const first = await postDailyIfMissing(
      store,
      at('2026-12-01T00:05:00Z'),
      submit
    );
    const again = await postDailyIfMissing(
      store,
      at('2026-12-01T13:00:00Z'),
      submit
    );
    expect(first).toEqual({
      posted: true,
      dayKey: '2026-12-01',
      postId: 't3_1',
    });
    expect(again).toEqual({
      posted: false,
      dayKey: '2026-12-01',
      reason: 'exists',
    });
    expect(titles).toEqual(['Kora · Tue 1 Dec · easy']);
    expect(store.dumpHash(keys.posts())).toEqual({ '2026-12-01': 't3_1' });

    // Le lendemain, un nouveau post.
    await postDailyIfMissing(store, at('2026-12-06T00:05:00Z'), submit);
    expect(titles).toEqual([
      'Kora · Tue 1 Dec · easy',
      'Kora · Sun 6 Dec · fearsome',
    ]);
  });

  it('ne publie qu’une fois quand deux tâches partent en même temps', async () => {
    const store = createMemoryStore();
    let calls = 0;
    const submit = async () => {
      calls++;
      return 't3_x';
    };
    await Promise.all([
      postDailyIfMissing(store, at('2026-12-02T00:05:00Z'), submit),
      postDailyIfMissing(store, at('2026-12-02T00:05:01Z'), submit),
    ]);
    expect(calls).toBe(1);
  });

  it('lève la réservation si Reddit refuse, pour qu’un nouvel essai publie', async () => {
    const store = createMemoryStore();
    await expect(
      postDailyIfMissing(store, at('2026-12-03T00:05:00Z'), async () => {
        throw new Error('Reddit indisponible');
      })
    ).rejects.toThrow('Reddit indisponible');
    expect(store.dumpHash(keys.posts())).toEqual({});
    const retry = await postDailyIfMissing(
      store,
      at('2026-12-03T00:10:00Z'),
      async () => 't3_y'
    );
    expect(retry.posted).toBe(true);
  });
});
