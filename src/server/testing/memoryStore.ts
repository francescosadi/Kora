// Un faux Redis en mémoire, pour les tests : juste les commandes de KoraStore,
// avec le même comportement que Redis pour ce qu'en fait Kora.

import type { KoraStore, ZMember } from '../redis';

export type MemoryStore = KoraStore & {
  // Pour les tests : le contenu brut d'un hash.
  readonly dumpHash: (key: string) => Record<string, string>;
};

export function createMemoryStore(): MemoryStore {
  const strings = new Map<string, string>();
  const hashes = new Map<string, Map<string, string>>();
  const zsets = new Map<string, Map<string, number>>();

  const hash = (key: string) => {
    let h = hashes.get(key);
    if (h === undefined) {
      h = new Map();
      hashes.set(key, h);
    }
    return h;
  };
  const zset = (key: string) => {
    let z = zsets.get(key);
    if (z === undefined) {
      z = new Map();
      zsets.set(key, z);
    }
    return z;
  };
  // Ordre de Redis : score croissant, puis membre par ordre lexicographique.
  const sorted = (key: string): ZMember[] =>
    [...zset(key).entries()]
      .map(([member, score]) => ({ member, score }))
      .sort(
        (a, b) =>
          a.score - b.score ||
          (a.member < b.member ? -1 : a.member > b.member ? 1 : 0)
      );

  return {
    get: async (key) => strings.get(key),
    hGet: async (key, field) => hashes.get(key)?.get(field),
    hSet: async (key, fieldValues) => {
      const h = hash(key);
      let added = 0;
      for (const [field, value] of Object.entries(fieldValues)) {
        if (!h.has(field)) added++;
        h.set(field, value);
      }
      return added;
    },
    hSetNX: async (key, field, value) => {
      const h = hash(key);
      if (h.has(field)) return 0;
      h.set(field, value);
      return 1;
    },
    hDel: async (key, fields) => {
      const h = hashes.get(key);
      let removed = 0;
      for (const field of fields) if (h?.delete(field) === true) removed++;
      return removed;
    },
    hGetAll: async (key) => Object.fromEntries(hashes.get(key) ?? []),
    hMGet: async (key, fields) =>
      fields.map((field) => hashes.get(key)?.get(field) ?? null),
    hIncrBy: async (key, field, value) => {
      const h = hash(key);
      const next = Number(h.get(field) ?? '0') + value;
      h.set(field, String(next));
      return next;
    },
    zAdd: async (key, ...members) => {
      const z = zset(key);
      let added = 0;
      for (const { member, score } of members) {
        if (!z.has(member)) added++;
        z.set(member, score);
      }
      return added;
    },
    zRange: async (key, start, stop) => {
      const all = sorted(key);
      const from = Number(start);
      const to = Number(stop) < 0 ? all.length + Number(stop) : Number(stop);
      return all.slice(from, to + 1);
    },
    zRank: async (key, member) => {
      const index = sorted(key).findIndex((entry) => entry.member === member);
      return index === -1 ? undefined : index;
    },
    zScore: async (key, member) => zsets.get(key)?.get(member),
    zCard: async (key) => zsets.get(key)?.size ?? 0,
    dumpHash: (key) => Object.fromEntries(hashes.get(key) ?? []),
  };
}
