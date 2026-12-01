// Les cartes de FapFap en SVG, redessinées d'après les sources Skia de Flatta
// (kora-kit/visuels/cartes : CardFace.tsx, CardBack.tsx, geometry.ts,
// suitPaths.ts) avec les mêmes proportions et les mêmes couleurs.
//
// Ce fichier ne dépend de rien : tools/generate-cards.ts le charge tel quel
// avec Node pour écrire les fichiers .svg de ce dossier, et Card.tsx s'en
// sert pour dessiner les cartes directement dans la page.

export type CardSuit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type CardRank = '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10';

export type CardFaceSpec = {
  readonly id: string;
  readonly rank: CardRank;
  readonly suit: CardSuit;
};

// ---------- Proportions (geometry.ts) ----------

// Largeur du dessin : celle des modèles de cartes de Flatta (250 x 350).
export const CARD_WIDTH = 250;
export const CARD_RATIO = 1.4;
export const CARD_HEIGHT = CARD_WIDTH * CARD_RATIO;

// En fraction de la largeur, sauf mention contraire.
const CARD = {
  radius: 0.093,
  border: 0.02,
  indexLeft: 0.112,
  indexTop: 0.103,
  rankCapHeight: 0.234,
  smallSuit: 0.19,
  smallSuitCenterX: 0.19,
  smallSuitCenterY: 0.555,
  bigSuit: 0.31,
  bigSuitCenterX: 0.755,
  // Celle-ci est une fraction de la hauteur.
  bigSuitCenterYOfHeight: 0.78,
  backFrame: 0.045,
  backLatticeStep: 0.24,
  backLatticeWidth: 0.018,
} as const;

// Les chiffres de Nunito Black mesurent 0,775 fois la taille de la police.
const NUNITO_CAP_HEIGHT = 0.775;

// ---------- Couleurs (style.md, palette Wax) ----------

export const COLORS = {
  cardTop: '#FFFDF7',
  cardBottom: '#EFE5D0',
  cardEdge: '#CDBF9F',
  gold: '#D4A64A',
  ivory: '#FBF6EC',
  backField: '#1F2A6B',
  backLattice: '#C9CDE6',
  suits: {
    hearts: '#C62828',
    diamonds: '#C62828',
    spades: '#1A1A1A',
    clubs: '#1A1A1A',
  },
} as const;

// ---------- Enseignes (suitPaths.ts), dans une boîte de 100 x 100 ----------

const SUIT_BOX = 100;

function circle(cx: number, cy: number, r: number): string {
  return `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0 Z`;
}

export const SUIT_PATHS: Readonly<Record<CardSuit, string>> = {
  hearts:
    'M 50 94 C 40 82 12 60 12 32 C 12 16 22 6 33 6 C 42 6 48 12 50 20 ' +
    'C 52 12 58 6 67 6 C 78 6 88 16 88 32 C 88 60 60 82 50 94 Z',
  diamonds: 'M 50 2 L 84 50 L 50 98 L 16 50 Z',
  spades:
    'M 50 2 C 44 14 6 38 6 62 C 6 76 16 84 28 84 C 37 84 44 80 48 74 ' +
    'C 47 84 43 92 34 98 L 66 98 C 57 92 53 84 52 74 ' +
    'C 56 80 63 84 72 84 C 84 84 94 76 94 62 C 94 38 56 14 50 2 Z',
  clubs: [
    circle(50, 30, 22),
    circle(26, 60, 22),
    circle(74, 60, 22),
    circle(50, 54, 13),
    'M 46 62 C 46 76 42 84 34 91 L 66 91 C 58 84 54 76 54 62 Z',
  ].join(' '),
};

// ---------- Le paquet ----------

const SUITS: readonly CardSuit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANKS: readonly CardRank[] = ['3', '4', '5', '6', '7', '8', '9', '10'];

// Les 31 cartes de FapFap, du 3 au 10 sans le 10 de pique, avec les
// identifiants du moteur (« 7-hearts »).
export const FAPFAP_FACES: readonly CardFaceSpec[] = SUITS.flatMap((suit) =>
  RANKS.filter((rank) => !(rank === '10' && suit === 'spades')).map((rank) => ({
    id: `${rank}-${suit}`,
    rank,
    suit,
  }))
);

// ---------- Formes ----------
//
// Les formes sont calculées une seule fois ici. Les fichiers .svg et les
// composants React (Card.tsx) les dessinent à l'identique.

// Deux décimales suffisent largement et gardent les fichiers lisibles.
function n(value: number): string {
  return String(Math.round(value * 100) / 100);
}

// L'échelle d'une enseigne garde quatre décimales : arrondie à deux, une
// grande enseigne perdrait jusqu'à un demi-point.
function scale4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

// Nunito Black dans l'appli ; les polices de repli servent quand un fichier
// .svg est affiché seul, sans la feuille de style de la page.
export const CARD_FONT = "Nunito, 'Arial Rounded MT Bold', Arial, sans-serif";

export type SuitPlacement = {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
};

export type FaceShapes = {
  readonly radius: number;
  readonly border: number;
  readonly ink: string;
  readonly rank: {
    readonly x: number;
    readonly y: number;
    readonly fontSize: number;
  };
  readonly smallSuit: SuitPlacement;
  readonly bigSuit: SuitPlacement;
};

function placeSuit(
  centerX: number,
  centerY: number,
  size: number
): SuitPlacement {
  return {
    x: centerX - size / 2,
    y: centerY - size / 2,
    scale: scale4(size / SUIT_BOX),
  };
}

// Une face de 3 à 10 : le chiffre en haut à gauche, une petite enseigne
// dessous, une grande enseigne en bas à droite.
export function faceShapes(card: CardFaceSpec): FaceShapes {
  const w = CARD_WIDTH;
  const h = CARD_HEIGHT;
  const rankHeight = w * CARD.rankCapHeight;
  return {
    radius: w * CARD.radius,
    border: Math.max(1, w * CARD.border),
    ink: COLORS.suits[card.suit],
    rank: {
      x: w * CARD.indexLeft,
      y: w * CARD.indexTop + rankHeight,
      fontSize: rankHeight / NUNITO_CAP_HEIGHT,
    },
    smallSuit: placeSuit(
      w * CARD.smallSuitCenterX,
      w * CARD.smallSuitCenterY,
      w * CARD.smallSuit
    ),
    bigSuit: placeSuit(
      w * CARD.bigSuitCenterX,
      h * CARD.bigSuitCenterYOfHeight,
      w * CARD.bigSuit
    ),
  };
}

export type BackShapes = {
  readonly radius: number;
  readonly field: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly radius: number;
  };
  readonly latticeWidth: number;
  // Tracés SVG du treillis et des losanges.
  readonly lines: string;
  readonly diamonds: string;
};

// Le dos provisoire inspiré du ndop : cadre doré, champ indigo, treillis clair
// en diagonale et petits losanges ivoire à chaque croisement.
function computeBackShapes(): BackShapes {
  const w = CARD_WIDTH;
  const h = CARD_HEIGHT;
  const radius = w * CARD.radius;
  const frame = w * CARD.backFrame;
  const left = frame;
  const top = frame;
  const innerW = w - 2 * frame;
  const innerH = h - 2 * frame;
  const step = w * CARD.backLatticeStep;

  // Les diagonales partent d'avant le champ pour le couvrir une fois découpées.
  // Le départ est un multiple du pas, pour que les croisements tombent pile
  // sous les losanges.
  const lines: string[] = [];
  const start = -Math.ceil(innerH / step) * step;
  for (let offset = start; offset <= innerW + innerH; offset += step) {
    const x = left + offset;
    lines.push(`M ${n(x)} ${n(top)} L ${n(x + innerH)} ${n(top + innerH)}`);
    lines.push(`M ${n(x)} ${n(top)} L ${n(x - innerH)} ${n(top + innerH)}`);
  }

  // Chaque rangée de croisements descend d'un demi-pas, en quinconce.
  const diamonds: string[] = [];
  const d = step * 0.16;
  for (let row = 0; (row * step) / 2 <= innerH + step; row++) {
    for (let col = -1; col * step <= innerW + step; col++) {
      const cx = left + col * step + (row % 2 === 0 ? 0 : step / 2);
      const cy = top + (row * step) / 2;
      diamonds.push(
        `M ${n(cx)} ${n(cy - d)} L ${n(cx + d)} ${n(cy)} L ${n(cx)} ${n(cy + d)} L ${n(cx - d)} ${n(cy)} Z`
      );
    }
  }

  return {
    radius,
    field: {
      x: left,
      y: top,
      width: innerW,
      height: innerH,
      radius: radius * 0.6,
    },
    latticeWidth: Math.max(1, w * CARD.backLatticeWidth),
    lines: lines.join(' '),
    diamonds: diamonds.join(' '),
  };
}

// Le dos ne change jamais : calculé une fois pour toutes.
export const BACK_SHAPES: BackShapes = computeBackShapes();

// ---------- Fichiers SVG ----------

function svgOpen(): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${n(CARD_HEIGHT)}" ` +
    `viewBox="0 0 ${CARD_WIDTH} ${n(CARD_HEIGHT)}">`
  );
}

function suitPath(suit: CardSuit, place: SuitPlacement): string {
  return (
    `<path transform="translate(${n(place.x)} ${n(place.y)}) scale(${place.scale})" ` +
    `d="${SUIT_PATHS[suit]}" fill="${COLORS.suits[suit]}"/>`
  );
}

// Sans ombre ni cadre doré : l'interface les ajoute selon la place de la
// carte sur la table.
export function cardFaceSvg(card: CardFaceSpec): string {
  const w = CARD_WIDTH;
  const h = CARD_HEIGHT;
  const s = faceShapes(card);
  const gradient = `face-${card.id}`;

  return [
    svgOpen(),
    '<defs>',
    `<linearGradient id="${gradient}" x1="0" y1="0" x2="0" y2="1">`,
    `<stop offset="0" stop-color="${COLORS.cardTop}"/>`,
    `<stop offset="1" stop-color="${COLORS.cardBottom}"/>`,
    '</linearGradient>',
    '</defs>',
    `<rect width="${w}" height="${n(h)}" rx="${n(s.radius)}" fill="url(#${gradient})"/>`,
    `<rect x="${n(s.border / 2)}" y="${n(s.border / 2)}" width="${n(w - s.border)}" ` +
      `height="${n(h - s.border)}" rx="${n(s.radius - s.border / 2)}" fill="none" ` +
      `stroke="${COLORS.cardEdge}" stroke-width="${n(s.border)}"/>`,
    `<text x="${n(s.rank.x)}" y="${n(s.rank.y)}" ` +
      `font-family="${CARD_FONT}" font-weight="900" ` +
      `font-size="${n(s.rank.fontSize)}" fill="${s.ink}">${card.rank}</text>`,
    suitPath(card.suit, s.smallSuit),
    suitPath(card.suit, s.bigSuit),
    '</svg>',
    '',
  ].join('\n');
}

export function cardBackSvg(): string {
  const w = CARD_WIDTH;
  const h = CARD_HEIGHT;
  const b = BACK_SHAPES;
  const f = b.field;

  return [
    svgOpen(),
    '<defs>',
    '<clipPath id="ndop-field">',
    `<rect x="${n(f.x)}" y="${n(f.y)}" width="${n(f.width)}" height="${n(f.height)}" rx="${n(f.radius)}"/>`,
    '</clipPath>',
    '</defs>',
    `<rect width="${w}" height="${n(h)}" rx="${n(b.radius)}" fill="${COLORS.gold}"/>`,
    '<g clip-path="url(#ndop-field)">',
    `<rect x="${n(f.x)}" y="${n(f.y)}" width="${n(f.width)}" height="${n(f.height)}" fill="${COLORS.backField}"/>`,
    `<path d="${b.lines}" fill="none" stroke="${COLORS.backLattice}" ` +
      `stroke-width="${n(b.latticeWidth)}" stroke-opacity="0.75"/>`,
    `<path d="${b.diamonds}" fill="${COLORS.ivory}" fill-opacity="0.9"/>`,
    '</g>',
    '</svg>',
    '',
  ].join('\n');
}

// Nom de fichier de chaque dessin, à côté de ce module.
export const BACK_FILE = 'back-ndop.svg';

export function faceFile(card: CardFaceSpec): string {
  return `${card.id}.svg`;
}
