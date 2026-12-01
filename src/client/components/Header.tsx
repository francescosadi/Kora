import { exitExpandedMode } from '@devvit/web/client';
import { ChevronLeft } from 'lucide-react';
import type { MouseEvent } from 'react';
import { parseDayKey, type DayKey, type Weekday } from '../../shared/week';
import { useI18n } from '../i18n/context';
import { formatDay } from '../i18n/core';
import { LangToggle } from './LangToggle';

function leaveExpandedMode(event: MouseEvent) {
  try {
    exitExpandedMode(event.nativeEvent);
  } catch {
    // Déjà dans le fil : rien à fermer.
  }
}

// Le bandeau du haut : retour au post, nom, date et difficulté, langue, pli.
export function Header({
  dayKey,
  tier,
  trickNumber,
}: {
  readonly dayKey: DayKey;
  readonly tier: Weekday;
  readonly trickNumber?: number | undefined;
}) {
  const { t, lang } = useI18n();
  const date = formatDay(lang, parseDayKey(dayKey), {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });
  return (
    <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-bar-line bg-bar px-3">
      <button
        type="button"
        onClick={leaveExpandedMode}
        aria-label={t('table.back')}
        title={t('table.back')}
        className="flex size-10 items-center justify-center rounded-xl bg-coral shadow-[0_4px_0_var(--color-coral-lip)] active:translate-y-0.5 active:shadow-[0_2px_0_var(--color-coral-lip)]"
      >
        <ChevronLeft size={20} strokeWidth={3} aria-hidden="true" />
      </button>
      <div className="min-w-0 grow">
        <div className="font-title text-[20px] leading-tight text-cream">
          {t('app.name')}
        </div>
        <div className="truncate text-[12px] font-bold text-muted">
          {t('table.subtitle', {
            date,
            level: t(`difficulty.${tier}`),
          })}
        </div>
      </div>
      <LangToggle />
      {trickNumber !== undefined && (
        <div className="rounded-xl bg-panel px-3 py-1.5 text-[13px] font-black whitespace-nowrap">
          {t('table.trick', { number: trickNumber })}
        </div>
      )}
    </header>
  );
}
