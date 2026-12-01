// Les cartes dessinées directement dans la page, avec les formes de
// cardSvg.ts : elles prennent la police Nunito chargée par l'appli.

import { useId } from 'react';
import {
  BACK_SHAPES,
  CARD_FONT,
  CARD_HEIGHT,
  CARD_RATIO,
  CARD_WIDTH,
  COLORS,
  faceShapes,
  SUIT_PATHS,
  type CardFaceSpec,
  type CardSuit,
  type SuitPlacement,
} from './cardSvg';

const VIEW_BOX = `0 0 ${CARD_WIDTH} ${CARD_HEIGHT}`;

// Identifiant utilisable dans url(#...), unique dans la page.
function useSvgId(prefix: string): string {
  return `${prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

function SuitPath({
  suit,
  place,
}: {
  readonly suit: CardSuit;
  readonly place: SuitPlacement;
}) {
  return (
    <path
      transform={`translate(${place.x} ${place.y}) scale(${place.scale})`}
      d={SUIT_PATHS[suit]}
      fill={COLORS.suits[suit]}
    />
  );
}

type CardProps = {
  readonly width: number;
  readonly className?: string | undefined;
};

export function CardFace({
  card,
  width,
  className,
}: CardProps & { readonly card: CardFaceSpec }) {
  const s = faceShapes(card);
  const gradient = useSvgId('face');
  return (
    <svg
      width={width}
      height={width * CARD_RATIO}
      viewBox={VIEW_BOX}
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={COLORS.cardTop} />
          <stop offset="1" stopColor={COLORS.cardBottom} />
        </linearGradient>
      </defs>
      <rect
        width={CARD_WIDTH}
        height={CARD_HEIGHT}
        rx={s.radius}
        fill={`url(#${gradient})`}
      />
      <rect
        x={s.border / 2}
        y={s.border / 2}
        width={CARD_WIDTH - s.border}
        height={CARD_HEIGHT - s.border}
        rx={s.radius - s.border / 2}
        fill="none"
        stroke={COLORS.cardEdge}
        strokeWidth={s.border}
      />
      <text
        x={s.rank.x}
        y={s.rank.y}
        fontFamily={CARD_FONT}
        fontWeight={900}
        fontSize={s.rank.fontSize}
        fill={s.ink}
      >
        {card.rank}
      </text>
      <SuitPath suit={card.suit} place={s.smallSuit} />
      <SuitPath suit={card.suit} place={s.bigSuit} />
    </svg>
  );
}

export function CardBack({ width, className }: CardProps) {
  const b = BACK_SHAPES;
  const clip = useSvgId('ndop');
  return (
    <svg
      width={width}
      height={width * CARD_RATIO}
      viewBox={VIEW_BOX}
      className={className}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clip}>
          <rect
            x={b.field.x}
            y={b.field.y}
            width={b.field.width}
            height={b.field.height}
            rx={b.field.radius}
          />
        </clipPath>
      </defs>
      <rect
        width={CARD_WIDTH}
        height={CARD_HEIGHT}
        rx={b.radius}
        fill={COLORS.gold}
      />
      <g clipPath={`url(#${clip})`}>
        <rect
          x={b.field.x}
          y={b.field.y}
          width={b.field.width}
          height={b.field.height}
          fill={COLORS.backField}
        />
        <path
          d={b.lines}
          fill="none"
          stroke={COLORS.backLattice}
          strokeWidth={b.latticeWidth}
          strokeOpacity={0.75}
        />
        <path d={b.diamonds} fill={COLORS.ivory} fillOpacity={0.9} />
      </g>
    </svg>
  );
}

// Une enseigne seule, pour le motif demandé.
export function SuitGlyph({
  suit,
  size,
  color,
}: {
  readonly suit: CardSuit;
  readonly size: number;
  readonly color?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <path d={SUIT_PATHS[suit]} fill={color ?? COLORS.suits[suit]} />
    </svg>
  );
}
