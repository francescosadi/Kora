import { describe, expect, it } from "vitest";
import { createRng, createSeed } from "../src/random";

function draws(seed: string, count: number): number[] {
  const rng = createRng(seed);
  return Array.from({ length: count }, () => rng.nextUint32());
}

describe("createSeed", () => {
  it("encode les octets reçus en hexadécimal", () => {
    const bytes = Uint8Array.from({ length: 16 }, (_, i) => i * 17);
    expect(createSeed(bytes)).toBe("00112233445566778899aabbccddeeff");
  });

  it("refuse moins de 128 bits d'aléa", () => {
    expect(() => createSeed(new Uint8Array(15))).toThrow();
  });
});

describe("createRng", () => {
  // Les tirages doivent rester identiques d'une version à l'autre : une partie
  // rejouée en cas de litige doit redonner exactement la même distribution.
  // Valeurs de référence calculées avec le SHA-256 de Node, sur deux blocs.
  it("suit exactement SHA-256(graine:compteur), bloc après bloc", () => {
    expect(draws("flatta-test", 10)).toEqual([
      441953205, 4267472227, 21362252, 2997636229, 2692794445, 1422314954, 3917984059, 3176376381,
      1138007793, 3000117555,
    ]);
  });

  it("donne la même suite pour la même graine", () => {
    expect(draws("partie-42", 50)).toEqual(draws("partie-42", 50));
  });

  it("donne des suites différentes pour des graines différentes", () => {
    expect(draws("partie-42", 8)).not.toEqual(draws("partie-43", 8));
  });

  it("refuse une graine vide ou hors ASCII imprimable", () => {
    expect(() => createRng("")).toThrow();
    expect(() => createRng("graine-é")).toThrow();
  });

  it("reste dans les bornes demandées", () => {
    const rng = createRng("bornes");
    for (let i = 0; i < 2000; i++) {
      const value = rng.nextInt(7);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(7);
    }
    expect(rng.nextInt(1)).toBe(0);
  });

  it("refuse une borne invalide", () => {
    const rng = createRng("bornes");
    expect(() => rng.nextInt(0)).toThrow();
    expect(() => rng.nextInt(2.5)).toThrow();
    expect(() => rng.nextInt(0x100000001)).toThrow();
  });

  it("tire les valeurs de façon uniforme", () => {
    // 60 000 tirages sur 6 valeurs : l'écart type de chaque compte vaut environ
    // 91, une tolérance de 500 laisse plus de cinq écarts types.
    const rng = createRng("uniformite");
    const counts = new Array<number>(6).fill(0);
    for (let i = 0; i < 60000; i++) {
      counts[rng.nextInt(6)]++;
    }
    for (const count of counts) {
      expect(Math.abs(count - 10000)).toBeLessThan(500);
    }
  });
});

describe("shuffle", () => {
  it("rend une permutation des mêmes éléments sans toucher l'original", () => {
    const deck = Array.from({ length: 35 }, (_, i) => i);
    const before = [...deck];
    const shuffled = createRng("melange").shuffle(deck);
    expect(deck).toEqual(before);
    expect(shuffled).toHaveLength(35);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(before);
    expect(shuffled).not.toEqual(before);
  });

  it("mélange de la même façon pour la même graine", () => {
    const deck = Array.from({ length: 35 }, (_, i) => i);
    expect(createRng("melange").shuffle(deck)).toEqual(createRng("melange").shuffle(deck));
  });

  it("produit les six ordres de trois cartes avec la même fréquence", () => {
    const rng = createRng("permutations");
    const counts = new Map<string, number>();
    for (let i = 0; i < 60000; i++) {
      const order = rng.shuffle(["a", "b", "c"]).join("");
      counts.set(order, (counts.get(order) ?? 0) + 1);
    }
    expect(counts.size).toBe(6);
    for (const count of counts.values()) {
      expect(Math.abs(count - 10000)).toBeLessThan(500);
    }
  });
});
