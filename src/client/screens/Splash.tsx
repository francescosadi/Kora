// Le post dans le fil, d'après docs/maquettes/1-post-dans-le-fil.html : un
// éventail de cartes, le nom, la règle en une phrase, la difficulté du jour
// et les boutons qui ouvrent la table et le classement.

import { requestExpandedMode } from '@devvit/web/client';
import { Play, Trophy } from 'lucide-react';
import type { MouseEvent } from 'react';
import { difficultyFor, parseDayKey, type DayKey } from '../../shared/week';
import { CardBack, CardFace } from '../cards/Card';
import { LangToggle } from '../components/LangToggle';
import { useI18n } from '../i18n/context';
import { formatDay } from '../i18n/core';
import { useSavedLang } from '../i18n/useSavedLang';

const FAN_CARD = 58;

function openTable(event: MouseEvent) {
  requestExpandedMode(event.nativeEvent, 'game');
}

function openLeaderboard(event: MouseEvent) {
  requestExpandedMode(event.nativeEvent, 'leaderboard');
}

export function Splash({ dayKey }: { readonly dayKey: DayKey }) {
  const { t, lang } = useI18n();
  const day = formatDay(lang, parseDayKey(dayKey), { weekday: 'long' });
  useSavedLang();
  const level = t(`difficulty.${difficultyFor(dayKey).tier}`);

  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-2 overflow-hidden bg-night p-3">
      <div
        className="ndop-texture absolute inset-0 opacity-35"
        aria-hidden="true"
      />
      <div className="absolute top-2 right-2">
        <LangToggle />
      </div>
      <div className="relative flex h-[92px] items-end" aria-hidden="true">
        <CardBack
          width={FAN_CARD}
          className="translate-y-1.5 -rotate-[14deg]"
        />
        <div className="z-10 -ml-[18px] rounded-[6px] ring-2 ring-saffron">
          <CardFace
            card={{ id: '3-hearts', rank: '3', suit: 'hearts' }}
            width={FAN_CARD + 4}
            className="block"
          />
        </div>
        <CardBack
          width={FAN_CARD}
          className="-ml-[18px] translate-y-1.5 rotate-[14deg]"
        />
      </div>
      <h1 className="relative font-title text-[40px] leading-none text-cream">
        {t('app.name')}
      </h1>
      <p className="relative text-center text-[14px] font-extrabold text-soft">
        {t('splash.rule')}
        <br />
        {t('splash.daily')}
      </p>
      <div className="relative flex gap-2 text-[12px] font-extrabold">
        <span className="rounded-[10px] bg-coral px-2.5 py-1">
          {t('splash.today', { day, level })}
        </span>
      </div>
      <button
        type="button"
        onClick={openTable}
        className="relative mt-1 flex h-12 items-center gap-2 rounded-2xl bg-saffron px-7 text-[19px] font-black text-on-saffron shadow-[0_5px_0_var(--color-saffron-lip)] active:translate-y-0.5 active:shadow-[0_3px_0_var(--color-saffron-lip)]"
      >
        <Play
          size={18}
          fill="currentColor"
          strokeWidth={2.5}
          aria-hidden="true"
        />
        {t('splash.play')}
      </button>
      <button
        type="button"
        onClick={openLeaderboard}
        className="relative mt-1 flex h-9 items-center gap-1.5 rounded-xl bg-panel px-4 text-[14px] font-extrabold text-cream shadow-[0_3px_0_var(--color-stone-lip)] active:translate-y-0.5 active:shadow-[0_1px_0_var(--color-stone-lip)]"
      >
        <Trophy size={15} strokeWidth={2.5} aria-hidden="true" />
        {t('splash.leaderboard')}
      </button>
    </div>
  );
}
