// Le post dans le fil, d'après docs/maquettes/1-post-dans-le-fil.html : un
// éventail de cartes, le nom, la règle en une phrase, la difficulté et les
// chiffres du jour, la série et le flair du joueur, et les boutons qui
// ouvrent la table, les règles et le classement.

import { requestExpandedMode } from '@devvit/web/client';
import { CircleHelp, MapPin, Play, Trophy } from 'lucide-react';
import { useEffect, useState, type MouseEvent } from 'react';
import type { TodayResponse } from '../../shared/api';
import { flairFor } from '../../shared/flair';
import { difficultyFor, parseDayKey, type DayKey } from '../../shared/week';
import { fetchToday } from '../api';
import { CardBack, CardFace } from '../cards/Card';
import { HowToPlay } from '../components/HowToPlay';
import { useHowTo } from '../components/howToSeen';
import { LangToggle } from '../components/LangToggle';
import { useI18n } from '../i18n/context';
import { formatDay } from '../i18n/core';

const FAN_CARD = 52;

function openTable(event: MouseEvent) {
  requestExpandedMode(event.nativeEvent, 'game');
}

function openLeaderboard(event: MouseEvent) {
  requestExpandedMode(event.nativeEvent, 'leaderboard');
}

const SECONDARY =
  'flex h-9 items-center gap-1.5 rounded-xl bg-panel px-3.5 text-[14px] font-extrabold text-cream shadow-[0_3px_0_var(--color-stone-lip)] active:translate-y-0.5 active:shadow-[0_1px_0_var(--color-stone-lip)]';

export function Splash({ dayKey }: { readonly dayKey: DayKey }) {
  const { t, lang, setLang } = useI18n();
  const day = formatDay(lang, parseDayKey(dayKey), { weekday: 'long' });
  const level = t(`difficulty.${difficultyFor(dayKey).tier}`);
  // Dans le fil, les règles ne s'ouvrent que sur demande.
  const howTo = useHowTo(false);
  const [today, setToday] = useState<TodayResponse | null>(null);

  // Le post s'affiche tout de suite ; les chiffres du jour, la langue
  // enregistrée, la série et le flair arrivent avec /api/today.
  useEffect(() => {
    let active = true;
    void fetchToday().then((response) => {
      if (!active || !response.ok) return;
      if (response.data.lang !== null) setLang(response.data.lang);
      setToday(response.data);
    });
    return () => {
      active = false;
    };
  }, [setLang]);

  const players = today?.day.players ?? 0;
  const stats = today?.loggedIn === true ? today.stats : null;

  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-2 overflow-hidden bg-night p-3">
      <div
        className="ndop-texture absolute inset-0 opacity-35"
        aria-hidden="true"
      />
      <div className="absolute top-2 right-2">
        <LangToggle />
      </div>
      <div className="relative flex h-[80px] items-end" aria-hidden="true">
        <CardBack
          width={FAN_CARD}
          className="translate-y-1.5 -rotate-[14deg]"
        />
        <div className="z-10 -ml-4 rounded-[6px] ring-2 ring-saffron">
          <CardFace
            card={{ id: '3-hearts', rank: '3', suit: 'hearts' }}
            width={FAN_CARD + 4}
            className="block"
          />
        </div>
        <CardBack
          width={FAN_CARD}
          className="-ml-4 translate-y-1.5 rotate-[14deg]"
        />
      </div>
      <h1 className="relative font-title text-[38px] leading-none text-cream">
        {t('app.name')}
      </h1>
      <p className="relative text-center text-[14px] font-extrabold text-soft">
        {t('splash.rule')}
        <br />
        {t('splash.daily')}
      </p>
      <div className="relative flex flex-wrap justify-center gap-1.5 text-[12px] font-extrabold">
        <span className="rounded-[10px] bg-coral px-2.5 py-1">
          {t('splash.today', { day, level })}
        </span>
        {today !== null && (
          <span className="rounded-[10px] bg-panel px-2.5 py-1">
            {players === 0
              ? t('splash.firstToday')
              : players === 1
                ? t('splash.playersOne')
                : t('splash.playersMany', { count: players })}
          </span>
        )}
        {today !== null && players > 0 && (
          <span className="rounded-[10px] bg-panel px-2.5 py-1 text-gold-light">
            {t('splash.wonToday', { percent: today.day.wonPercent })}
          </span>
        )}
      </div>
      {stats !== null && (
        <div className="relative flex items-center gap-2 text-[12px] font-extrabold text-soft">
          <span>
            {stats.streak === 1
              ? t('splash.streakOne')
              : t('splash.streakMany', { count: stats.streak })}
          </span>
          <span aria-hidden="true">·</span>
          <span className="flex items-center gap-1 text-turquoise">
            <MapPin size={13} strokeWidth={2.6} aria-hidden="true" />
            {t('splash.flair', { city: flairFor(stats.wins).city })}
          </span>
        </div>
      )}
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
      <div className="relative mt-1 flex gap-2">
        <button type="button" onClick={howTo.show} className={SECONDARY}>
          <CircleHelp size={15} strokeWidth={2.5} aria-hidden="true" />
          {t('splash.howTo')}
        </button>
        <button type="button" onClick={openLeaderboard} className={SECONDARY}>
          <Trophy size={15} strokeWidth={2.5} aria-hidden="true" />
          {t('splash.leaderboard')}
        </button>
      </div>
      {howTo.open && <HowToPlay onClose={howTo.close} />}
    </div>
  );
}
