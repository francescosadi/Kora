// Hasard déterministe : même graine, même suite de tirages, donc même partie.
//
// Les tirages viennent de SHA-256 en mode compteur : le bloc n vaut
// SHA-256("<graine>:<n>"). Un générateur rapide non cryptographique laisserait
// un joueur remonter à son état à partir des cartes qu'il voit, et en déduire
// les mains adverses. Ici, sans la graine, les tirages sont imprévisibles, et
// n'importe qui peut refaire le calcul avec un outil SHA-256 standard pour
// vérifier une partie une fois la graine révélée (docs/SECURITE.md, section 5).

import { asciiBytes, sha256, toHex } from "./sha256";

// 128 bits au minimum : en dessous, on pourrait essayer toutes les graines.
const MIN_SEED_BYTES = 16;

// Transforme des octets aléatoires en graine. Les octets doivent venir du
// générateur cryptographique du système : crypto.randomBytes sur le serveur,
// expo-crypto sur le téléphone. Jamais de Math.random.
export function createSeed(randomBytes: Uint8Array): string {
  if (randomBytes.length < MIN_SEED_BYTES) {
    throw new Error(
      `Graine trop courte : ${MIN_SEED_BYTES} octets minimum, ${randomBytes.length} fournis.`,
    );
  }
  return toHex(randomBytes);
}

export interface Rng {
  // Entier uniforme dans [0, 2^32[.
  nextUint32(): number;
  // Entier uniforme dans [0, maxExclusive[, sans biais.
  nextInt(maxExclusive: number): number;
  // Nouveau tableau mélangé (Fisher-Yates). Le tableau reçu n'est pas modifié.
  shuffle<T>(items: readonly T[]): T[];
}

export function createRng(seed: string): Rng {
  if (seed.length === 0) {
    throw new Error("La graine ne peut pas être vide.");
  }
  // Vérifie tout de suite l'alphabet de la graine, plutôt qu'au premier tirage.
  asciiBytes(seed);

  let counter = 0;
  let block: DataView = new DataView(new ArrayBuffer(0));
  let position = 0;

  function nextUint32(): number {
    if (position >= block.byteLength) {
      block = new DataView(sha256(asciiBytes(`${seed}:${counter}`)).buffer);
      counter++;
      position = 0;
    }
    const value = block.getUint32(position);
    position += 4;
    return value;
  }

  function nextInt(maxExclusive: number): number {
    if (!Number.isInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > 0x100000000) {
      throw new Error(`Borne invalide : ${maxExclusive}.`);
    }
    // Rejet des tirages au-delà du dernier multiple complet de la borne :
    // un simple modulo favoriserait légèrement les petites valeurs.
    const limit = 0x100000000 - (0x100000000 % maxExclusive);
    let value = nextUint32();
    while (value >= limit) {
      value = nextUint32();
    }
    return value % maxExclusive;
  }

  function shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = nextInt(i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  return { nextUint32, nextInt, shuffle };
}
