// Écrit les 31 faces de FapFap et le dos ndop dans src/client/cards/.
// Lancer avec : npm run cards (Node 24 lit le TypeScript sans compilation).
// Un test vérifie que les fichiers restent identiques à ce que produit cardSvg.ts.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BACK_FILE,
  cardBackSvg,
  cardFaceSvg,
  FAPFAP_FACES,
  faceFile,
} from '../src/client/cards/cardSvg.ts';

const dir = join(import.meta.dirname, '..', 'src', 'client', 'cards');

for (const card of FAPFAP_FACES) {
  writeFileSync(join(dir, faceFile(card)), cardFaceSvg(card));
}
writeFileSync(join(dir, BACK_FILE), cardBackSvg());

console.log(`${FAPFAP_FACES.length} faces et 1 dos écrits dans ${dir}`);
