// « Comment jouer » : les quatre règles qui suffisent pour jouer la donne du
// jour, chacune illustrée avec nos cartes. Les phrases suivent les règles de
// FapFap (kora-kit, regles/fapfap.*.md, sections 6, 7 et 9).

import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { CardBack, CardFace } from '../cards/Card';
import type { CardFaceSpec } from '../cards/cardSvg';
import { useI18n } from '../i18n/context';
import type { MessageKey } from '../i18n/core';

const card = (
  rank: CardFaceSpec['rank'],
  suit: CardFaceSpec['suit']
): CardFaceSpec => ({ id: `${rank}-${suit}`, rank, suit });

const SMALL = 40;

function Mini({
  c,
  ring,
  dim,
}: {
  readonly c: CardFaceSpec;
  readonly ring?: boolean;
  readonly dim?: boolean;
}) {
  return (
    <span
      className={`inline-block rounded-[5px] ${ring === true ? 'ring-2 ring-saffron' : ''} ${
        dim === true ? 'opacity-40' : ''
      }`}
    >
      <CardFace card={c} width={SMALL} className="block" />
    </span>
  );
}

// 1. Le motif demandé est Koubi : le joueur doit jouer son 4 de Koubi.
function FollowPicture() {
  return (
    <div className="flex items-center gap-3">
      <Mini c={card('7', 'hearts')} />
      <span className="h-8 w-px bg-felt-rim" />
      <div className="flex gap-1">
        <Mini c={card('4', 'hearts')} ring />
        <Mini c={card('9', 'spades')} dim />
        <Mini c={card('10', 'clubs')} dim />
      </div>
    </div>
  );
}

// 2. Pique demandé : le 9 de pique prend, le 10 de Zing ne prend pas.
function ControlPicture() {
  return (
    <div className="flex gap-1">
      <Mini c={card('5', 'spades')} />
      <Mini c={card('9', 'spades')} ring />
      <Mini c={card('10', 'diamonds')} dim />
    </div>
  );
}

// 3. Cinq plis : seul le cinquième compte.
function LastPicture() {
  return (
    <div className="flex items-end gap-1">
      {[1, 2, 3, 4].map((n) => (
        <span key={n} className="opacity-50">
          <CardBack width={26} />
        </span>
      ))}
      <span className="rounded-[4px] ring-2 ring-saffron">
        <CardBack width={34} />
      </span>
    </div>
  );
}

// 4. Le Kora : un 3 d'un motif que personne d'autre n'a.
function KoraPicture() {
  return (
    <div className="flex items-center gap-2">
      <Mini c={card('3', 'diamonds')} ring />
      <span className="font-title text-[22px] text-gold-light">x2</span>
    </div>
  );
}

type Point = {
  readonly title: MessageKey;
  readonly body: MessageKey;
  readonly picture: ReactNode;
};

const POINTS: readonly Point[] = [
  {
    title: 'howTo.followTitle',
    body: 'howTo.followBody',
    picture: <FollowPicture />,
  },
  {
    title: 'howTo.controlTitle',
    body: 'howTo.controlBody',
    picture: <ControlPicture />,
  },
  {
    title: 'howTo.lastTitle',
    body: 'howTo.lastBody',
    picture: <LastPicture />,
  },
  {
    title: 'howTo.koraTitle',
    body: 'howTo.koraBody',
    picture: <KoraPicture />,
  },
];

export function HowToPlay({ onClose }: { readonly onClose: () => void }) {
  const { t } = useI18n();
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-title"
      className="absolute inset-0 z-30 flex flex-col bg-night/95"
    >
      <div className="flex shrink-0 items-center justify-between px-4 pt-3">
        <h2 id="how-to-title" className="font-title text-[24px] text-cream">
          {t('howTo.title')}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('howTo.closeLabel')}
          title={t('howTo.closeLabel')}
          className="flex size-9 items-center justify-center rounded-xl bg-felt-rim"
        >
          <X size={18} strokeWidth={2.75} aria-hidden="true" />
        </button>
      </div>
      {/* min-h-0 : sans lui, la liste ne rétrécit pas et passe sous le
          bouton au lieu de défiler. */}
      <div className="flex min-h-0 grow flex-col gap-2.5 overflow-y-auto px-4 pt-2 pb-5">
        <p className="text-[13px] font-bold text-soft">{t('howTo.intro')}</p>
        <ol className="flex flex-col gap-2.5">
          {POINTS.map((point, i) => (
            <li
              key={point.title}
              className="flex flex-col gap-2 rounded-[16px] border border-felt-rim bg-panel-deep px-3 py-2.5"
            >
              <div className="flex items-center gap-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-saffron text-[13px] font-black text-on-saffron">
                  {i + 1}
                </span>
                <h3 className="text-[15px] font-black text-cream">
                  {t(point.title)}
                </h3>
              </div>
              <div className="flex items-center gap-3">
                <div aria-hidden="true" className="shrink-0">
                  {point.picture}
                </div>
              </div>
              <p className="text-[13px] leading-snug font-bold text-soft">
                {t(point.body)}
              </p>
            </li>
          ))}
        </ol>
      </div>
      <div className="shrink-0 border-t border-felt-rim px-4 pt-3 pb-4">
        <button
          type="button"
          onClick={onClose}
          className="h-12 w-full rounded-2xl bg-saffron text-[17px] font-black text-on-saffron shadow-[0_5px_0_var(--color-saffron-lip)] active:translate-y-0.5 active:shadow-[0_3px_0_var(--color-saffron-lip)]"
        >
          {t('howTo.close')}
        </button>
      </div>
    </div>
  );
}
