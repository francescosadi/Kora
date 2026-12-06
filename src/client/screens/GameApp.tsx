// La vue étendue du post : charge la donne du jour auprès du serveur, puis
// montre la table, ou directement l'écran Résultat si la partie est déjà
// jouée. Le classement s'ouvre par-dessus, et son bouton retour y ramène.

import { LoaderCircle, RotateCcw } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { TodayResponse } from '../../shared/api';
import {
  createDailyDealFromSeed,
  PLAYER_ID,
  type DailyDeal,
} from '../../shared/daily';
import { fetchToday, postFinish } from '../api';
import { createDailyGame, type DailyGame } from '../game/dailyGame';
import { createSubmitter, type Submitter } from '../game/submission';
import { wait, yieldToUi } from '../game/timing';
import { useI18n } from '../i18n/context';
import { Leaderboard } from './Leaderboard';
import { Result } from './Result';
import { Table } from './Table';

type Session = {
  readonly loggedIn: boolean;
  readonly deal: DailyDeal;
  readonly game: DailyGame;
  readonly submitter: Submitter;
};

type Screen =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error' }
  | {
      readonly kind: 'played';
      readonly today: TodayResponse;
      readonly deal: DailyDeal;
    }
  | { readonly kind: 'playing'; readonly session: Session };

// Une partie, créée une seule fois par chargement : la donne vient de la
// graine envoyée par le serveur, et les coups du joueur restent en mémoire
// tant que l'envoi n'a pas réussi.
function createSession(today: TodayResponse): Session {
  const deal = createDailyDealFromSeed(today.dayKey, today.seed);
  const game = createDailyGame(deal, { wait, yieldToUi, trickPauseMs: 1200 });
  const submitter = createSubmitter(() =>
    postFinish(
      deal.dayKey,
      game
        .getMoves()
        .filter((move) => move.playerId === PLAYER_ID)
        .map((move) => move.cardId)
    )
  );
  return { loggedIn: today.loggedIn, deal, game, submitter };
}

function Centered({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-night px-6 text-center">
      {children}
    </div>
  );
}

function PlayedScreen({
  today,
  deal,
  onLeaderboard,
}: {
  readonly today: TodayResponse;
  readonly deal: DailyDeal;
  readonly onLeaderboard: () => void;
}) {
  const { t } = useI18n();
  const result = today.result;
  if (result === null) return null;
  return (
    <Result
      deal={deal}
      outcome={{
        won: result.won,
        winnerId: result.winnerId,
        reason: result.reason,
        claim: null,
        double: result.points === 2,
      }}
      submit={{
        kind: 'done',
        response: {
          status: 'ok',
          alreadyRecorded: true,
          result,
          sameAsYou: today.sameAsYou ?? [],
          stats: today.stats,
          day: today.day,
        },
      }}
      onRetry={() => undefined}
      onLeaderboard={onLeaderboard}
      loggedIn={today.loggedIn}
      note={t('end.alreadyPlayed')}
    />
  );
}

export function GameApp() {
  const { t, setLang } = useI18n();
  const [screen, setScreen] = useState<Screen>({ kind: 'loading' });
  const [board, setBoard] = useState(false);
  // Un seul chargement à la fois, même si React lance l'effet deux fois.
  const loading = useRef(false);

  const apply = useCallback(
    (response: Awaited<ReturnType<typeof fetchToday>>) => {
      loading.current = false;
      if (!response.ok) {
        setScreen({ kind: 'error' });
        return;
      }
      const today = response.data;
      if (today.lang !== null) setLang(today.lang);
      setScreen(
        today.result === null
          ? { kind: 'playing', session: createSession(today) }
          : {
              kind: 'played',
              today,
              deal: createDailyDealFromSeed(today.dayKey, today.seed),
            }
      );
    },
    [setLang]
  );

  // L'écran part de « chargement » ; seul le bouton Réessayer y revient.
  const load = useCallback(() => {
    if (loading.current) return;
    loading.current = true;
    void fetchToday().then(apply);
  }, [apply]);

  useEffect(load, [load]);

  const openBoard = useCallback(() => setBoard(true), []);

  // La table reste en mémoire pendant que le classement est ouvert : la
  // partie et son envoi vivent dans la session, pas dans l'écran.
  if (board) return <Leaderboard onBack={() => setBoard(false)} />;

  switch (screen.kind) {
    case 'loading':
      return (
        <Centered>
          <LoaderCircle
            size={28}
            className="text-saffron motion-safe:animate-spin"
            aria-hidden="true"
          />
          <p className="text-[15px] font-extrabold text-soft">
            {t('loading.today')}
          </p>
        </Centered>
      );
    case 'error':
      return (
        <Centered>
          <p className="text-[15px] font-extrabold text-soft">
            {t('loading.error')}
          </p>
          <button
            type="button"
            onClick={() => {
              setScreen({ kind: 'loading' });
              load();
            }}
            className="flex h-11 items-center gap-2 rounded-2xl bg-saffron px-6 text-[16px] font-black text-on-saffron shadow-[0_5px_0_var(--color-saffron-lip)] active:translate-y-0.5 active:shadow-[0_3px_0_var(--color-saffron-lip)]"
          >
            <RotateCcw size={16} strokeWidth={2.75} aria-hidden="true" />
            {t('loading.retry')}
          </button>
        </Centered>
      );
    case 'played':
      return (
        <PlayedScreen
          today={screen.today}
          deal={screen.deal}
          onLeaderboard={openBoard}
        />
      );
    case 'playing':
      return (
        <Table
          deal={screen.session.deal}
          game={screen.session.game}
          submitter={screen.session.submitter}
          onLeaderboard={openBoard}
          loggedIn={screen.session.loggedIn}
        />
      );
  }
}
