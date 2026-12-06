// L'écran Résultat, d'après docs/maquettes/3-resultat.html : l'issue et les
// points, la part des joueurs qui ont joué comme toi à chaque pli, la série,
// le texte à partager, les mains de départ et l'heure de la prochaine donne.
// Il s'affiche à la fin de la partie, et à l'ouverture si elle est déjà jouée.

import {
  canRunAsUser,
  context,
  navigateToPost,
  showLoginPrompt,
  showToast,
} from '@devvit/web/client';
import {
  Flag,
  LogIn,
  LoaderCircle,
  MapPin,
  MessageCircle,
  RotateCcw,
  Trophy,
  X,
} from 'lucide-react';
import { useEffect, useState, type MouseEvent } from 'react';
import type { ErrorCode, FinishResponse } from '../../shared/api';
import { EBO_ID, NANA_ID, PLAYER_ID, type DailyDeal } from '../../shared/daily';
import type {
  ClaimCategory,
  FapFapReason,
} from '../../shared/engine/fapfap/src/index';
import { flairFor } from '../../shared/flair';
import { shareText, trickMarks, type TrickMark } from '../../shared/share';
import { postComment } from '../api';
import { CardFace } from '../cards/Card';
import { Header } from '../components/Header';
import { useNames } from '../components/names';
import { formatCountdown, formatLocalTime, nextDealAt } from '../game/nextDeal';
import type { SubmitState } from '../game/submission';
import { useI18n } from '../i18n/context';
import { localeOf, type MessageKey } from '../i18n/core';

export type Outcome = {
  readonly won: boolean;
  readonly winnerId: string | null;
  readonly reason: FapFapReason;
  readonly claim: ClaimCategory | null;
  // Victoire par Kora : elle compte double.
  readonly double: boolean;
};

const REJECTION: Readonly<Record<ErrorCode, MessageKey>> = {
  not_logged_in: 'errors.not_logged_in',
  day_closed: 'errors.day_closed',
  server_error: 'errors.server',
  bad_request: 'errors.rejected',
  invalid_day: 'errors.rejected',
  illegal_move: 'errors.rejected',
  incomplete_moves: 'errors.rejected',
  extra_moves: 'errors.rejected',
  not_played: 'errors.not_played',
  comment_failed: 'errors.comment_failed',
};

const PANEL =
  'rounded-[18px] border border-felt-rim bg-panel-deep px-3.5 py-3 flex flex-col';

// L'heure, rafraîchie chaque seconde pour le compte à rebours.
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function RetryButton({ onRetry }: { readonly onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onRetry}
      className="flex h-9 items-center gap-2 self-center rounded-xl bg-saffron px-4 text-[14px] font-black text-on-saffron shadow-[0_4px_0_var(--color-saffron-lip)] active:translate-y-0.5 active:shadow-[0_2px_0_var(--color-saffron-lip)]"
    >
      <RotateCcw size={15} strokeWidth={2.75} aria-hidden="true" />
      {t('end.retry')}
    </button>
  );
}

// Ce que dit le serveur tant que la partie n'est pas validée.
function Pending({
  submit,
  onRetry,
}: {
  readonly submit: Exclude<SubmitState, { kind: 'done' }>;
  readonly onRetry: () => void;
}) {
  const { t } = useI18n();
  switch (submit.kind) {
    case 'idle':
    case 'sending':
      return (
        <div className="flex items-center justify-center gap-2 text-[13px] font-extrabold text-soft">
          <LoaderCircle
            size={16}
            className="motion-safe:animate-spin"
            aria-hidden="true"
          />
          {t('end.saving')}
        </div>
      );
    case 'offline':
      return (
        <div className="flex flex-col gap-2 text-center">
          <p className="text-[13px] font-bold text-coral">
            {t('errors.network')}
          </p>
          <RetryButton onRetry={onRetry} />
        </div>
      );
    case 'rejected':
      return (
        <div className="flex flex-col gap-2 text-center">
          <p className="text-[13px] font-bold text-coral">
            {t(REJECTION[submit.code])}
          </p>
          {submit.code === 'server_error' && <RetryButton onRetry={onRetry} />}
        </div>
      );
  }
}

// Les cinq plis du joueur, dessinés : plein et coché pour un pli gagné, plein
// et barré pour un pli perdu, en pointillé pour un pli non joué.
export function TrickMarks({
  marks,
}: {
  readonly marks: readonly TrickMark[];
}) {
  const { t } = useI18n();
  const label = t('share.marksLabel', {
    marks: marks.map((mark) => t(`share.markNames.${mark}`)).join(', '),
  });
  return (
    <div role="img" aria-label={label} className="flex gap-1.5">
      {marks.map((mark, i) => (
        <svg
          key={i}
          width="22"
          height="22"
          viewBox="0 0 22 22"
          aria-hidden="true"
        >
          {mark === 'none' ? (
            <circle
              cx="11"
              cy="11"
              r="9.5"
              fill="none"
              stroke="var(--color-stone)"
              strokeWidth="2"
              strokeDasharray="3 3"
            />
          ) : (
            <circle
              cx="11"
              cy="11"
              r="10.5"
              fill={
                mark === 'won' ? 'var(--color-turquoise)' : 'var(--color-coral)'
              }
            />
          )}
          {mark === 'won' && (
            <path
              d="M6.5 11.5l3 3 6-6.5"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {mark === 'lost' && (
            <path
              d="M7.5 7.5l7 7M14.5 7.5l-7 7"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          )}
        </svg>
      ))}
    </div>
  );
}

function SameAsYou({ response }: { readonly response: FinishResponse }) {
  const { t } = useI18n();
  const last = response.sameAsYou.length - 1;
  return (
    <div className="flex flex-col gap-2">
      {response.sameAsYou.map((share, i) => (
        <div
          key={share.trick}
          className="flex items-center gap-2.5"
          role="img"
          aria-label={t('result.likeYouLabel', {
            number: share.trick,
            percent: share.percent,
            players: share.players,
          })}
        >
          <span
            className="w-[52px] text-[12px] font-extrabold text-soft"
            aria-hidden="true"
          >
            {t('result.trick', { number: share.trick })}
          </span>
          <div
            className="h-3 grow overflow-hidden rounded-md bg-felt-rim"
            aria-hidden="true"
          >
            <div
              className={`h-full ${i === last ? 'bg-saffron' : 'bg-turquoise'}`}
              style={{ width: `${share.percent}%` }}
            />
          </div>
          <span
            className="w-[96px] text-right text-[12px] font-extrabold"
            aria-hidden="true"
          >
            {t('result.likeYou', { percent: share.percent })}
          </span>
        </div>
      ))}
    </div>
  );
}

function Stat({
  value,
  label,
}: {
  readonly value: number;
  readonly label: string;
}) {
  return (
    <div className="flex flex-1 flex-col items-center gap-0.5">
      <span className="font-title text-[22px] leading-none text-gold-light">
        {value}
      </span>
      <span className="text-center text-[11px] font-extrabold text-soft">
        {label}
      </span>
    </div>
  );
}

// Le flair : la ville atteinte sur la route de Loum à Kribi, et la suivante.
function FlairLine({ wins }: { readonly wins: number }) {
  const { t } = useI18n();
  const flair = flairFor(wins);
  return (
    <div className="flex flex-col gap-1.5 border-t border-felt-rim pt-2.5">
      <div className="flex items-center gap-1.5 text-[14px] font-black text-turquoise">
        <MapPin size={15} strokeWidth={2.6} aria-hidden="true" />
        {t('result.flair', { city: flair.city })}
      </div>
      <div
        className="h-2.5 overflow-hidden rounded-md bg-felt-rim"
        aria-hidden="true"
      >
        <div
          className="h-full bg-turquoise"
          style={{ width: `${Math.round(flair.progress * 100)}%` }}
        />
      </div>
      <p className="text-[12px] font-bold text-muted">
        {flair.next === null
          ? t('result.flairEnd')
          : flair.next.remaining === 1
            ? t('result.flairNextOne', { city: flair.next.city })
            : t('result.flairNextMany', {
                count: flair.next.remaining,
                city: flair.next.city,
              })}
      </p>
    </div>
  );
}

// Les cinq cartes de départ d'Ebo, de Nana et du joueur.
function HandsSheet({
  deal,
  onClose,
}: {
  readonly deal: DailyDeal;
  readonly onClose: () => void;
}) {
  const { t } = useI18n();
  const names = useNames();
  const order = [EBO_ID, NANA_ID, PLAYER_ID];
  return (
    <div
      className="absolute inset-0 z-20 flex items-end bg-black/70"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="hands-title"
        className="flex w-full flex-col gap-3 rounded-t-[22px] border-t border-felt-rim bg-panel px-4 pt-4 pb-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="hands-title" className="font-title text-[22px] text-cream">
            {t('result.handsTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('result.close')}
            title={t('result.close')}
            className="flex size-9 items-center justify-center rounded-xl bg-felt-rim"
          >
            <X size={18} strokeWidth={2.75} aria-hidden="true" />
          </button>
        </div>
        {order.map((id) => {
          const seat = deal.state.seats.find((s) => s.id === id);
          if (seat === undefined) return null;
          return (
            <div key={id} className="flex flex-col gap-1.5">
              <span
                className={`text-[14px] font-black ${id === PLAYER_ID ? 'text-gold-light' : ''}`}
              >
                {names.player(id)}
              </span>
              <ul className="flex gap-1.5">
                {seat.hand.map((card) => (
                  <li key={card.id} aria-label={names.card(card)}>
                    <CardFace card={card} width={56} className="block" />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Result({
  deal,
  outcome,
  submit,
  onRetry,
  onLeaderboard,
  loggedIn,
  note,
}: {
  readonly deal: DailyDeal;
  readonly outcome: Outcome;
  readonly submit: SubmitState;
  readonly onRetry: () => void;
  readonly onLeaderboard: () => void;
  readonly loggedIn: boolean;
  readonly note?: string | undefined;
}) {
  const { t, lang } = useI18n();
  const names = useNames();
  const now = useNow();
  const [showHands, setShowHands] = useState(false);
  const tier = deal.difficulty.tier;

  const title = outcome.won
    ? t('end.youWin')
    : t('end.theyWin', {
        name: outcome.winnerId === null ? '' : names.player(outcome.winnerId),
      });
  const reason =
    outcome.reason === 'claim' && outcome.claim !== null
      ? t(`end.claims.${outcome.claim}`)
      : t(`end.reasons.${outcome.reason}`);
  const Icon = outcome.won ? Trophy : Flag;

  const response = submit.kind === 'done' ? submit.response : null;
  const text =
    response === null
      ? null
      : shareText(lang, {
          dayKey: deal.dayKey,
          tier,
          result: response.result,
          streak: response.stats.streak,
        });

  // Le partage : d'abord en commentaire au nom du joueur, s'il l'accepte.
  // Si la permission est refusée ou si l'envoi échoue, le texte est copié et
  // le post s'ouvre, pour le coller soi-même.
  const onShare = async (event: MouseEvent) => {
    if (!loggedIn) {
      showLoginPrompt();
      return;
    }
    if (text === null) return;
    let shared = false;
    try {
      if (await canRunAsUser(event.nativeEvent)) {
        const answer = await postComment(deal.dayKey, lang);
        if (answer.ok) {
          shared = true;
          showToast(
            answer.data.alreadyPosted
              ? t('result.alreadyPosted')
              : t('result.posted')
          );
        }
      }
    } catch {
      // Permission indisponible hors de Reddit : on copie.
    }
    if (!shared) {
      try {
        await navigator.clipboard.writeText(text);
        showToast(t('result.copied'));
      } catch {
        showToast(t('result.copyFailed'));
        return;
      }
    }
    // Les commentaires sont sous le post : on l'ouvre.
    const postId = context.postId;
    if (postId !== undefined) {
      try {
        navigateToPost(postId);
      } catch {
        // Hors de Reddit (tests locaux) : rien à ouvrir.
      }
    }
  };

  const next = nextDealAt(now);

  return (
    <div className="relative mx-auto flex h-full max-w-[480px] flex-col bg-night">
      <Header dayKey={deal.dayKey} tier={tier} />
      <div className="flex grow flex-col gap-3 overflow-y-auto px-[18px] pt-3.5 pb-4">
        <div
          className="flex flex-col items-center gap-1.5 text-center"
          role="status"
          aria-live="polite"
        >
          <Icon
            size={40}
            strokeWidth={2}
            className={outcome.won ? 'text-gold-light' : 'text-coral'}
            aria-hidden="true"
          />
          <h1 className="font-title text-[28px] leading-none text-cream">
            {title}
          </h1>
          <div className="text-[14px] font-extrabold text-soft">{reason}</div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {response !== null && (
              <span className="rounded-xl bg-panel px-3 py-1 text-[13px] font-extrabold text-gold-light">
                {t('result.points', { count: response.result.points })}
              </span>
            )}
            {outcome.double && (
              <span className="text-[13px] font-extrabold text-gold-light">
                {t('end.koraDouble')}
              </span>
            )}
          </div>
          {response !== null && (
            <div className="rounded-xl bg-panel px-3 py-1 text-[13px] font-extrabold">
              {response.day.players <= 1
                ? t('result.dayStatsFirst')
                : t('result.dayStats', {
                    percent: response.day.wonPercent,
                    count: response.day.players,
                  })}
            </div>
          )}
          {note !== undefined && (
            <p className="text-[12px] font-bold text-muted">{note}</p>
          )}
        </div>

        <section className={`${PANEL} gap-2.5`} aria-labelledby="others-title">
          <h2 id="others-title" className="text-[14px] font-black text-cream">
            {t('result.howOthers')}
          </h2>
          {response === null ? (
            submit.kind === 'done' ? null : (
              <Pending submit={submit} onRetry={onRetry} />
            )
          ) : (
            <SameAsYou response={response} />
          )}
        </section>

        {response !== null && text !== null && (
          <>
            <section className={`${PANEL} gap-2.5`}>
              <div className="flex">
                <Stat
                  value={response.stats.streak}
                  label={t('result.streak')}
                />
                <Stat value={response.stats.wins} label={t('result.wins')} />
                <Stat
                  value={response.stats.bestStreak}
                  label={t('result.best')}
                />
              </div>
              <FlairLine wins={response.stats.wins} />
            </section>

            <section
              aria-label={t('share.label')}
              className="flex flex-col gap-2 rounded-[14px] border border-dashed border-stone bg-bar px-3 py-2.5"
            >
              <p className="text-[13px] leading-normal font-bold whitespace-pre-line text-soft select-text">
                {text.split('\n')[0]}
              </p>
              <TrickMarks marks={trickMarks(response.result)} />
              <p className="text-[13px] font-bold text-soft">
                {text.split('\n')[2]}
              </p>
            </section>
          </>
        )}

        <div className="grow" />

        <button
          type="button"
          onClick={(event) => void onShare(event)}
          disabled={loggedIn && text === null}
          className="flex h-[52px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-saffron text-[18px] font-black text-on-saffron shadow-[0_5px_0_var(--color-saffron-lip)] active:translate-y-0.5 active:shadow-[0_3px_0_var(--color-saffron-lip)] disabled:opacity-50"
        >
          {loggedIn ? (
            <MessageCircle size={20} strokeWidth={2.6} aria-hidden="true" />
          ) : (
            <LogIn size={20} strokeWidth={2.6} aria-hidden="true" />
          )}
          {loggedIn ? t('result.share') : t('result.loginToShare')}
        </button>
        <div className="flex shrink-0 gap-2.5">
          <button
            type="button"
            onClick={() => setShowHands(true)}
            className="h-[46px] flex-1 rounded-[14px] bg-royal text-[15px] font-black shadow-[0_4px_0_var(--color-royal-lip)] active:translate-y-0.5 active:shadow-[0_2px_0_var(--color-royal-lip)]"
          >
            {t('result.showHands')}
          </button>
          <button
            type="button"
            onClick={onLeaderboard}
            className="h-[46px] flex-1 rounded-[14px] bg-felt-rim text-[15px] font-black shadow-[0_4px_0_var(--color-stone-lip)] active:translate-y-0.5 active:shadow-[0_2px_0_var(--color-stone-lip)]"
          >
            {t('result.leaderboard')}
          </button>
        </div>
        <div className="shrink-0 text-center text-[12px] font-bold text-muted">
          {t('result.nextDeal', { countdown: formatCountdown(next - now) })}
          <br />
          {t('result.nextDealAt', {
            time: formatLocalTime(localeOf(lang), next),
          })}
        </div>
      </div>
      {showHands && (
        <HandsSheet deal={deal} onClose={() => setShowHands(false)} />
      )}
    </div>
  );
}
