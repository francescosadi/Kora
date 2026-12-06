// L'écran Classement, d'après docs/maquettes/4-classement.html : trois
// onglets (aujourd'hui, cette semaine, meilleures séries), les dix premiers,
// ta ligne en évidence, et ta semaine du lundi au dimanche.

import { Check, ChevronLeft, LoaderCircle, RotateCcw, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import type {
  Board,
  LeaderboardEntry,
  LeaderboardResponse,
  WeekDay,
} from '../../shared/api';
import { flairFor } from '../../shared/flair';
import { parseDayKey } from '../../shared/week';
import { fetchLeaderboard } from '../api';
import { leaveExpandedMode } from '../components/expanded';
import { LangToggle } from '../components/LangToggle';
import { useI18n } from '../i18n/context';
import { formatDay } from '../i18n/core';
import { useSavedLang } from '../i18n/useSavedLang';

type Tab = 'today' | 'week' | 'streaks';
const TABS: readonly Tab[] = ['today', 'week', 'streaks'];

type State =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error' }
  | { readonly kind: 'ready'; readonly data: LeaderboardResponse };

// Or, argent et bronze pour les trois premiers.
const MEDALS = ['text-gold-light', 'text-[#d9d2cb]', 'text-[#d9925b]'];

function boardOf(data: LeaderboardResponse, tab: Tab): Board {
  return tab === 'today'
    ? data.today
    : tab === 'week'
      ? data.week
      : data.streaks;
}

function Row({
  entry,
  me,
  value,
}: {
  readonly entry: LeaderboardEntry;
  readonly me: boolean;
  readonly value: string;
}) {
  const { t } = useI18n();
  return (
    <li
      aria-current={me ? 'true' : undefined}
      className={`flex h-[52px] shrink-0 items-center gap-2.5 rounded-[14px] border-2 px-3 ${
        me ? 'border-saffron bg-[#2a2116]' : 'border-transparent bg-panel'
      }`}
    >
      <span
        className={`w-[34px] font-title text-[18px] ${MEDALS[entry.rank - 1] ?? 'text-muted'}`}
      >
        {entry.rank}
      </span>
      <span
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-stone text-[13px] font-black"
        aria-hidden="true"
      >
        {entry.username.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 grow">
        <div className="truncate text-[15px] leading-tight font-black">
          u/{entry.username}
          {me && (
            <span className="font-extrabold text-gold-light">
              {' '}
              ({t('board.you')})
            </span>
          )}
        </div>
        <div className="truncate text-[12px] font-bold text-muted">
          {t('board.flair', { city: flairFor(entry.wins).city })}
        </div>
      </div>
      <span className="text-[14px] font-black whitespace-nowrap text-gold-light">
        {value}
      </span>
    </li>
  );
}

function WeekDot({ day }: { readonly day: WeekDay }) {
  const { t, lang } = useI18n();
  const date = parseDayKey(day.dayKey);
  const letter = formatDay(lang, date, { weekday: 'narrow' });
  const level = t(`difficulty.${day.tier}`);
  const label = t('week.dayLabel', {
    day: formatDay(lang, date, { weekday: 'long' }),
    level,
    status: t(`week.status.${day.status}`),
  });
  const look: Record<WeekDay['status'], string> = {
    won: 'bg-turquoise',
    lost: 'bg-coral',
    missed: 'bg-felt-rim',
    today: 'border-2 border-dashed border-saffron',
    upcoming: 'border-2 border-dashed border-stone',
  };
  return (
    <li aria-label={label} className="flex min-w-0 flex-col items-center gap-1">
      <span
        className={`flex size-[26px] items-center justify-center rounded-full ${look[day.status]}`}
        aria-hidden="true"
      >
        {day.status === 'won' && <Check size={15} strokeWidth={3.25} />}
        {day.status === 'lost' && <X size={15} strokeWidth={3.25} />}
      </span>
      <span className="text-[11px] font-extrabold text-soft" aria-hidden="true">
        {letter}
      </span>
      <span
        className="w-full text-center text-[9px] leading-tight font-bold tracking-tighter whitespace-nowrap text-muted"
        aria-hidden="true"
      >
        {level}
      </span>
    </li>
  );
}

export function Leaderboard({
  onBack,
}: {
  readonly onBack: (event: MouseEvent) => void;
}) {
  const { t } = useI18n();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [tab, setTab] = useState<Tab>('today');
  const loading = useRef(false);

  const load = useCallback(() => {
    if (loading.current) return;
    loading.current = true;
    void fetchLeaderboard().then((response) => {
      loading.current = false;
      setState(
        response.ok ? { kind: 'ready', data: response.data } : { kind: 'error' }
      );
    });
  }, []);

  useEffect(load, [load]);

  const valueOf = (score: number) =>
    tab === 'streaks'
      ? score === 1
        ? t('board.dayOne')
        : t('board.dayMany', { count: score })
      : score === 1
        ? t('board.pointOne')
        : t('board.pointMany', { count: score });

  let body;
  if (state.kind === 'loading') {
    body = (
      <div className="flex grow items-center justify-center gap-2 text-[15px] font-extrabold text-soft">
        <LoaderCircle
          size={20}
          className="text-saffron motion-safe:animate-spin"
          aria-hidden="true"
        />
        {t('board.loading')}
      </div>
    );
  } else if (state.kind === 'error') {
    body = (
      <div className="flex grow flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-[15px] font-extrabold text-soft">
          {t('board.error')}
        </p>
        <button
          type="button"
          onClick={() => {
            setState({ kind: 'loading' });
            load();
          }}
          className="flex h-11 items-center gap-2 rounded-2xl bg-saffron px-6 text-[16px] font-black text-on-saffron shadow-[0_5px_0_var(--color-saffron-lip)]"
        >
          <RotateCcw size={16} strokeWidth={2.75} aria-hidden="true" />
          {t('loading.retry')}
        </button>
      </div>
    );
  } else {
    const board = boardOf(state.data, tab);
    const me = board.me;
    const isMe = (entry: LeaderboardEntry) =>
      me !== null && entry.rank === me.rank;
    const meBelow = me !== null && !board.top.some(isMe);
    body = (
      <>
        <div
          role="tabpanel"
          className="flex grow flex-col gap-2 overflow-y-auto px-4 py-3.5"
        >
          {board.top.length === 0 ? (
            <p className="pt-6 text-center text-[14px] font-bold text-muted">
              {t('board.empty')}
            </p>
          ) : (
            <ol className="flex flex-col gap-2">
              {board.top.map((entry) => (
                <Row
                  key={entry.rank}
                  entry={entry}
                  me={isMe(entry)}
                  value={valueOf(entry.score)}
                />
              ))}
            </ol>
          )}
          <p className="pt-1 text-center text-[12px] font-bold text-muted">
            {t('board.players', { count: board.total })}
            {me === null && (
              <>
                <br />
                {t('board.notRanked')}
              </>
            )}
          </p>
        </div>
        {meBelow && (
          // Hors des dix premiers : ta ligne reste visible sous la liste,
          // avec ton rang.
          <ol className="shrink-0 border-t border-bar-line px-4 pt-2 pb-3">
            <Row entry={me} me value={valueOf(me.score)} />
          </ol>
        )}
        <section
          aria-labelledby="week-title"
          className="mx-4 mb-[18px] flex shrink-0 flex-col gap-2 rounded-[18px] border border-felt-rim bg-panel-deep px-3.5 py-3"
        >
          <h2 id="week-title" className="text-[13px] font-black text-cream">
            {t('week.title')}
          </h2>
          <ul className="grid grid-cols-7 gap-1.5">
            {state.data.myWeek.map((day) => (
              <WeekDot key={day.dayKey} day={day} />
            ))}
          </ul>
          <p className="text-[12px] font-bold text-muted">{t('week.note')}</p>
        </section>
      </>
    );
  }

  return (
    <div className="mx-auto flex h-full max-w-[480px] flex-col bg-night">
      <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-bar-line bg-bar px-3">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('board.back')}
          title={t('board.back')}
          className="flex size-10 items-center justify-center rounded-xl bg-coral shadow-[0_4px_0_var(--color-coral-lip)] active:translate-y-0.5 active:shadow-[0_2px_0_var(--color-coral-lip)]"
        >
          <ChevronLeft size={20} strokeWidth={3} aria-hidden="true" />
        </button>
        <h1 className="grow font-title text-[22px] text-cream">
          {t('board.title')}
        </h1>
        <LangToggle />
      </header>
      <div className="shrink-0 px-4 pt-3.5">
        <div
          role="tablist"
          aria-label={t('board.tabsLabel')}
          className="flex gap-1.5 rounded-[14px] bg-panel-deep p-1"
        >
          {TABS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`h-10 flex-1 rounded-[10px] px-1 text-[13px] leading-tight font-black ${
                tab === id ? 'bg-saffron text-on-saffron' : 'text-soft'
              }`}
            >
              {t(`board.tabs.${id}`)}
            </button>
          ))}
        </div>
      </div>
      {body}
    </div>
  );
}

// Le classement seul, ouvert depuis le post : il prend la langue enregistrée
// et son bouton retour referme la vue étendue.
export function StandaloneLeaderboard() {
  useSavedLang();
  return <Leaderboard onBack={leaveExpandedMode} />;
}
