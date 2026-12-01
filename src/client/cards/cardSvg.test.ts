import { describe, expect, it } from 'vitest';
import { createFapFapDeck } from '../../shared/engine/fapfap/src/deck';
import {
  BACK_FILE,
  cardBackSvg,
  cardFaceSvg,
  FAPFAP_FACES,
  faceFile,
} from './cardSvg';

// Le contenu de chaque fichier .svg du dossier, indexé par son nom.
const files = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('./*.svg', {
      query: '?raw',
      import: 'default',
      eager: true,
    })
  ).map(([path, content]) => [path.replace('./', ''), content])
);

describe('les cartes en SVG', () => {
  it('dessine exactement les 31 cartes du moteur', () => {
    const engineIds = createFapFapDeck().map((card) => card.id);
    expect(FAPFAP_FACES.map((card) => card.id)).toEqual(engineIds);
    expect(engineIds).toHaveLength(31);
  });

  it('a un fichier à jour pour chaque face et pour le dos (sinon : npm run cards)', () => {
    for (const card of FAPFAP_FACES) {
      expect(files[faceFile(card)]).toBe(cardFaceSvg(card));
    }
    expect(files[BACK_FILE]).toBe(cardBackSvg());
    expect(Object.keys(files)).toHaveLength(FAPFAP_FACES.length + 1);
  });
});
