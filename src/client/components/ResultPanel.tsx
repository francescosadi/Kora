// Le panneau de fin de manche : gagné ou perdu, la raison, et ce que le
// serveur a validé (points, série). L'écran Résultat complet viendra plus tard.

import { Flag, LoaderCircle, RotateCcw, Trophy } from 'lucide-react';
import type { ErrorCode } from '../../shared/api';
import type {
  ClaimCategory,
  FapFapReason,
} from '../../shared/engine/fapfap/src/index';
import type { SubmitState } from '../game/submission';
import { useI18n } from '../i18n/context';
import type { MessageKey } from '../i18n/core';
import { useNames } from './names';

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
};

function RetryButton({ onRetry }: { readonly onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onRetry}
      className="mt-1 flex h-10 items-center gap-2 rounded-2xl bg-saffron px-5 text-[15px] font-black text-on-saffron shadow-[0_4px_0_var(--color-saffron-lip)] active:translate-y-0.5 active:shadow-[0_2px_0_var(--color-saffron-lip)]"
    >
      <RotateCcw size={16} strokeWidth={2.75} aria-hidden="true" />
      {t('end.retry')}
    </button>
  );
}

function ServerLine({
  submit,
  onRetry,
}: {
  readonly submit: SubmitState;
  readonly onRetry: () => void;
}) {
  const { t } = useI18n();
  switch (submit.kind) {
    case 'idle':
    case 'sending':
      return (
        <div className="flex items-center gap-2 text-[13px] font-extrabold text-soft">
          <LoaderCircle
            size={16}
            className="motion-safe:animate-spin"
            aria-hidden="true"
          />
          {t('end.saving')}
        </div>
      );
    case 'done':
      return (
        <div className="flex flex-col items-center gap-0.5 text-[14px] font-extrabold">
          <span className="text-gold-light">
            {t('end.points', { count: submit.response.result.points })}
          </span>
          <span className="text-soft">
            {t('end.streak', { count: submit.response.stats.streak })}
          </span>
        </div>
      );
    case 'offline':
      return (
        <>
          <p className="text-[13px] font-bold text-coral">
            {t('errors.network')}
          </p>
          <RetryButton onRetry={onRetry} />
        </>
      );
    case 'rejected':
      return (
        <>
          <p className="text-[13px] font-bold text-coral">
            {t(REJECTION[submit.code])}
          </p>
          {submit.code === 'server_error' && <RetryButton onRetry={onRetry} />}
        </>
      );
  }
}

export function ResultPanel({
  outcome,
  submit,
  onRetry,
  note,
}: {
  readonly outcome: Outcome;
  readonly submit: SubmitState;
  readonly onRetry: () => void;
  readonly note?: string | undefined;
}) {
  const { t } = useI18n();
  const names = useNames();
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
  return (
    <div className="flex grow items-center justify-center px-4 pt-4 pb-4">
      <div
        role="status"
        aria-live="polite"
        className="flex w-full max-w-[358px] flex-col items-center gap-2 rounded-[22px] border border-bar-line bg-panel px-5 py-5 text-center"
      >
        <Icon
          size={32}
          strokeWidth={2.25}
          className={outcome.won ? 'text-saffron' : 'text-coral'}
          aria-hidden="true"
        />
        <div className="font-title text-[24px] leading-tight text-cream">
          {title}
        </div>
        <div className="rounded-[10px] bg-panel-deep px-3 py-1 text-[13px] font-extrabold text-soft">
          {reason}
        </div>
        {outcome.double && (
          <div className="text-[13px] font-extrabold text-gold-light">
            {t('end.koraDouble')}
          </div>
        )}
        <ServerLine submit={submit} onRetry={onRetry} />
        {note !== undefined && (
          <p className="text-[12px] font-bold text-muted">{note}</p>
        )}
      </div>
    </div>
  );
}
