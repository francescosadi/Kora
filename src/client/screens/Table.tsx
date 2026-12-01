// L'écran Table, d'après docs/maquettes/2-donne-du-jour.html : Ebo et Nana
// en haut, le pli sur le tapis, la main du joueur en bas.

import { exitExpandedMode } from '@devvit/web/client';
import { ChevronLeft, Flag, LoaderCircle, Trophy } from 'lucide-react';
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from 'react';
import {
  EBO_ID,
  NANA_ID,
  PLAYER_ID,
  parseDayKey,
  type DailyDeal,
} from '../../shared/daily';
import type {
  FapFapCard,
  FapFapView,
  Suit,
  Trick,
} from '../../shared/engine/fapfap/src/index';
import { CardBack, CardFace, SuitGlyph } from '../cards/Card';
import { LangToggle } from '../components/LangToggle';
import type { DailyGame } from '../game/dailyGame';
import { useI18n } from '../i18n/context';
import { formatDay } from '../i18n/core';
import {
  controllingPlay,
  displayedTrick,
  sortHand,
  trickSlots,
  tricksPlayed,
  tricksWonBy,
} from './tableModel';

const HAND_CARD = 66;
const TRICK_CARD = 64;
const BACK_CARD = 26;

function useNames() {
  const { t } = useI18n();
  return {
    player: (id: string) =>
      id === PLAYER_ID
        ? t('players.you')
        : id === EBO_ID
          ? t('players.ebo')
          : t('players.nana'),
    suit: (suit: Suit) => t(`cards.suits.${suit}`),
    card: (card: FapFapCard) =>
      t('cards.label', {
        rank: card.rank,
        suit: t(`cards.suits.${card.suit}`),
      }),
  };
}

function leaveExpandedMode(event: MouseEvent) {
  try {
    exitExpandedMode(event.nativeEvent);
  } catch {
    // Déjà dans le fil : rien à fermer.
  }
}

function Header({
  deal,
  trickNumber,
}: {
  readonly deal: DailyDeal;
  readonly trickNumber: number;
}) {
  const { t, lang } = useI18n();
  const date = formatDay(lang, parseDayKey(deal.dayKey), {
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
            level: t(`difficulty.${deal.difficulty.tier}`),
          })}
        </div>
      </div>
      <LangToggle />
      <div className="rounded-xl bg-panel px-3 py-1.5 text-[13px] font-black whitespace-nowrap">
        {t('table.trick', { number: trickNumber })}
      </div>
    </header>
  );
}

function Opponent({
  view,
  id,
  avatarClass,
  thinking,
}: {
  readonly view: FapFapView;
  readonly id: string;
  readonly avatarClass: string;
  readonly thinking: boolean;
}) {
  const { t } = useI18n();
  const names = useNames();
  const seat = view.seats.find((s) => s.id === id);
  const count = seat?.handCount ?? 0;
  const name = names.player(id);
  return (
    <div className="flex w-[150px] flex-col items-center gap-1.5">
      <div className="flex items-center gap-2">
        <span
          className={`flex size-9 items-center justify-center rounded-full font-title text-[18px] ${avatarClass} ${
            thinking ? 'ring-3 ring-saffron motion-safe:animate-pulse' : ''
          }`}
          aria-hidden="true"
        >
          {name.charAt(0)}
        </span>
        <div>
          <div className="text-[15px] font-black">{name}</div>
          <div className="text-[12px] font-bold text-muted">
            {t('table.tricksWon', { count: tricksWonBy(view, id) })}
          </div>
        </div>
      </div>
      <div
        className="flex h-[37px]"
        role="img"
        aria-label={t('table.cardsLeft', { name, count })}
      >
        {Array.from({ length: count }, (_, i) => (
          <CardBack
            key={i}
            width={BACK_CARD}
            className={i > 0 ? '-ml-3' : undefined}
          />
        ))}
      </div>
    </div>
  );
}

function Felt({
  view,
  trick,
}: {
  readonly view: FapFapView;
  readonly trick: Trick | null;
}) {
  const { t } = useI18n();
  const names = useNames();
  const led = trick?.plays[0]?.card.suit ?? null;
  const control = trick === null ? null : controllingPlay(trick);
  const holder = trick?.winnerId ?? control?.playerId ?? null;

  let caption = '';
  if (trick !== null) {
    if (trick.winnerId !== null) {
      caption =
        trick.winnerId === PLAYER_ID
          ? t('table.youTakeTrick')
          : t('table.takesTrick', { name: names.player(trick.winnerId) });
    } else if (control !== null) {
      caption =
        control.playerId === PLAYER_ID
          ? t('table.controlYou', { rank: control.card.rank })
          : t('table.control', {
              name: names.player(control.playerId),
              rank: control.card.rank,
            });
    } else {
      caption =
        trick.leaderId === PLAYER_ID
          ? t('table.opensYou')
          : t('table.opens', { name: names.player(trick.leaderId) });
    }
  }

  return (
    <section className="felt relative mx-3 mt-3.5 flex h-[min(330px,40vh)] min-h-[250px] flex-col items-center justify-center gap-3.5 rounded-[28px] border-3 border-felt-rim">
      <div className="absolute top-3 left-3.5 flex items-center gap-1.5 text-[12px] font-extrabold text-felt-ink">
        <CardBack width={18} />
        {t('table.tricksPlayed', { count: tricksPlayed(view) })}
      </div>
      <div className="flex items-center gap-1.5 rounded-xl bg-black/35 px-3 py-1 text-[13px] font-extrabold">
        {led === null ? (
          t('table.noSuitLed')
        ) : (
          <>
            {t('table.suitLed')}
            <SuitGlyph suit={led} size={16} color="#FFFFFF" />
            {names.suit(led)}
          </>
        )}
      </div>
      {trick !== null && (
        <div className="flex items-end gap-4">
          {trickSlots(view, trick).map(({ playerId, play }) => {
            const name = names.player(playerId);
            return (
              <div
                key={playerId}
                className="flex flex-col items-center gap-1.5"
              >
                {play === undefined ? (
                  <div
                    className="h-[90px] w-16 rounded-[9px] border-2 border-dashed border-white/45"
                    role="img"
                    aria-label={t('table.slot', { name })}
                  />
                ) : (
                  <div
                    role="img"
                    aria-label={names.card(play.card)}
                    className={`rounded-[7px] shadow-[0_4px_10px_rgba(0,0,0,0.35)] ${
                      playerId === holder ? 'ring-3 ring-saffron' : ''
                    }`}
                  >
                    <CardFace
                      card={play.card}
                      width={TRICK_CARD}
                      className="block"
                    />
                  </div>
                )}
                <span
                  className={`text-[12px] font-extrabold ${
                    playerId === PLAYER_ID ? 'text-gold-light' : 'text-felt-ink'
                  }`}
                >
                  {name}
                </span>
              </div>
            );
          })}
        </div>
      )}
      <div className="min-h-5 px-4 text-center text-[13px] font-extrabold text-gold-light">
        {caption}
      </div>
    </section>
  );
}

function Status({
  view,
  legalCardIds,
  thinking,
  nudge,
}: {
  readonly view: FapFapView;
  readonly legalCardIds: readonly string[];
  readonly thinking: string | null;
  readonly nudge: string | null;
}) {
  const { t } = useI18n();
  const names = useNames();
  const hand = view.seats.find((s) => s.id === PLAYER_ID)?.hand ?? [];

  if (legalCardIds.length > 0) {
    const led = view.ledSuit;
    const hint =
      led === null
        ? t('table.leadHint')
        : hand.some((card) => card.suit === led)
          ? t('table.followHint', { suit: names.suit(led) })
          : t('table.freeHint', { suit: names.suit(led) });
    return (
      <div className="px-4 pt-3.5 text-center" aria-live="polite">
        <div className="text-[16px] font-black">{t('table.yourTurn')}</div>
        <div
          className={`text-[13px] font-bold ${nudge === null ? 'text-soft' : 'text-coral'}`}
        >
          {nudge ?? hint}
        </div>
      </div>
    );
  }
  if (thinking !== null) {
    return (
      <div
        className="flex items-center justify-center gap-2 px-4 pt-3.5 text-[15px] font-extrabold text-soft"
        aria-live="polite"
      >
        <LoaderCircle
          size={18}
          className="motion-safe:animate-spin"
          aria-hidden="true"
        />
        {t('table.thinking', { name: names.player(thinking) })}
      </div>
    );
  }
  return (
    <div className="px-4 pt-3.5 text-center text-[15px] font-extrabold text-soft">
      {view.phase === 'finished' ? '' : t('table.waiting')}
    </div>
  );
}

function Hand({
  view,
  legalCardIds,
  picked,
  onTap,
}: {
  readonly view: FapFapView;
  readonly legalCardIds: readonly string[];
  readonly picked: string | null;
  readonly onTap: (card: FapFapCard) => void;
}) {
  const names = useNames();
  const myTurn = legalCardIds.length > 0;
  const hand = sortHand(view.seats.find((s) => s.id === PLAYER_ID)?.hand ?? []);
  return (
    <div className="flex grow items-center justify-center gap-1 px-4 pt-6">
      {hand.map((card) => {
        const playable = legalCardIds.includes(card.id);
        const isPicked = picked === card.id;
        const ring = isPicked
          ? 'ring-3 ring-saffron'
          : myTurn && playable
            ? 'ring-3 ring-turquoise'
            : '';
        const dim = myTurn && !playable ? 'opacity-45' : '';
        return (
          <button
            key={card.id}
            type="button"
            onClick={() => onTap(card)}
            aria-label={names.card(card)}
            aria-pressed={isPicked}
            aria-disabled={!playable}
            className={`rounded-[7px] shadow-[0_6px_0_#B9AE9C] transition-transform duration-150 ${ring} ${dim} ${
              isPicked ? '-translate-y-[18px]' : ''
            }`}
          >
            <CardFace card={card} width={HAND_CARD} className="block" />
          </button>
        );
      })}
    </div>
  );
}

function EndPanel({ view }: { readonly view: FapFapView }) {
  const { t } = useI18n();
  const names = useNames();
  const result = view.result;
  if (result === null) return null;
  const won = result.players.includes(PLAYER_ID);
  const winner = result.players[0];
  const title = won
    ? t('end.youWin')
    : t('end.theyWin', {
        name: winner === undefined ? '' : names.player(winner),
      });
  const reason =
    result.reason === 'claim' && result.claim !== null
      ? t(`end.claims.${result.claim}`)
      : t(`end.reasons.${result.reason}`);
  const Icon = won ? Trophy : Flag;
  return (
    <div className="flex grow items-center justify-center px-4 pt-4 pb-4">
      <div
        role="status"
        className="flex w-full max-w-[358px] flex-col items-center gap-2 rounded-[22px] border border-bar-line bg-panel px-5 py-5 text-center"
      >
        <Icon
          size={32}
          strokeWidth={2.25}
          className={won ? 'text-saffron' : 'text-coral'}
          aria-hidden="true"
        />
        <div className="font-title text-[24px] leading-tight text-cream">
          {title}
        </div>
        <div className="rounded-[10px] bg-panel-deep px-3 py-1 text-[13px] font-extrabold text-soft">
          {reason}
        </div>
        {result.stakeMultiplier > 1 && (
          <div className="text-[13px] font-extrabold text-gold-light">
            {t('end.koraDouble')}
          </div>
        )}
      </div>
    </div>
  );
}

export function Table({
  deal,
  game,
}: {
  readonly deal: DailyDeal;
  readonly game: DailyGame;
}) {
  const { t } = useI18n();
  const names = useNames();
  const snapshot = useSyncExternalStore(game.subscribe, game.getSnapshot);
  const { view, legalCardIds, shownTrick, thinking } = snapshot;
  const [selected, setSelected] = useState<string | null>(null);
  const [nudge, setNudge] = useState<string | null>(null);

  // start() n'agit qu'une fois, même si React lance l'effet deux fois.
  useEffect(() => game.start(), [game]);

  // Une carte choisie qui n'est plus jouable n'est plus choisie.
  const picked =
    selected !== null && legalCardIds.includes(selected) ? selected : null;
  const trick = displayedTrick(view, shownTrick);
  const finished = view.phase === 'finished' && shownTrick === null;

  const onTap = (card: FapFapCard) => {
    if (legalCardIds.length === 0) return;
    if (!legalCardIds.includes(card.id)) {
      setNudge(
        view.ledSuit === null
          ? null
          : t('table.mustFollow', { suit: names.suit(view.ledSuit) })
      );
      return;
    }
    setNudge(null);
    if (picked === card.id) {
      setSelected(null);
      game.play(card.id);
    } else {
      setSelected(card.id);
    }
  };

  return (
    <div className="mx-auto flex h-full max-w-[480px] flex-col bg-night">
      <Header deal={deal} trickNumber={Math.min(trick?.number ?? 1, 5)} />
      <div className="flex justify-between px-4 pt-3.5">
        <Opponent
          view={view}
          id={EBO_ID}
          avatarClass="bg-royal"
          thinking={thinking === EBO_ID}
        />
        <Opponent
          view={view}
          id={NANA_ID}
          avatarClass="bg-coral"
          thinking={thinking === NANA_ID}
        />
      </div>
      <Felt view={view} trick={trick} />
      {finished ? (
        <EndPanel view={view} />
      ) : (
        <>
          <Status
            view={view}
            legalCardIds={legalCardIds}
            thinking={thinking}
            nudge={nudge}
          />
          <Hand
            view={view}
            legalCardIds={legalCardIds}
            picked={picked}
            onTap={onTap}
          />
          <div className="pt-3 text-center text-[12px] font-bold text-muted">
            {t('table.tricksWon', { count: tricksWonBy(view, PLAYER_ID) })}
          </div>
          <div className="px-4 pt-1 pb-[18px] text-center text-[12px] font-bold text-muted">
            {picked === null ? t('table.tapHint') : t('table.tapAgain')}
          </div>
        </>
      )}
    </div>
  );
}
