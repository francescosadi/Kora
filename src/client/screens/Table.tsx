// L'écran Table, d'après docs/maquettes/2-donne-du-jour.html : Ebo et Nana
// en haut, le pli sur le tapis, la main du joueur en bas. À la fin de la
// manche, la partie part au serveur, qui valide le résultat, et l'écran
// Résultat prend la place de la table.

import { LoaderCircle } from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react';
import { EBO_ID, NANA_ID, PLAYER_ID, type DailyDeal } from '../../shared/daily';
import type {
  FapFapCard,
  FapFapView,
  Trick,
} from '../../shared/engine/fapfap/src/index';
import { CardBack, CardFace, SuitGlyph } from '../cards/Card';
import { Header } from '../components/Header';
import { HowToPlay } from '../components/HowToPlay';
import { useHowTo } from '../components/howToSeen';
import { useNames } from '../components/names';
import type { DailyGame } from '../game/dailyGame';
import type { Submitter } from '../game/submission';
import { useI18n } from '../i18n/context';
import { Result } from './Result';
import {
  controllingPlay,
  displayedTrick,
  fitScale,
  pileOf,
  sortHand,
  tricksWonBy,
  type Pile,
} from './tableModel';

const HAND_CARD = 66;
const BACK_CARD = 12;

// Les piles : chaque carte jouée reste devant son joueur. Chaque pli pose sa
// carte sur la précédente, décalée vers le bas à droite ; des plis d'avant ne
// dépasse que le coin du haut, avec le chiffre et l'enseigne.
const PILE_CARD = 52;
const PILE_HEIGHT = PILE_CARD * 1.4;
const PILE_DX = 25;
const PILE_DY = 35;
const PILE_MAX = 5;
const PILE_BOX_WIDTH = PILE_CARD + (PILE_MAX - 1) * PILE_DX;
const PILE_BOX_HEIGHT = PILE_HEIGHT + (PILE_MAX - 1) * PILE_DY;

function PileView({
  pile,
  holds,
  name,
}: {
  readonly pile: Pile;
  readonly holds: boolean;
  readonly name: string;
}) {
  const { t } = useI18n();
  const names = useNames();
  const last = pile.cards.length - 1;
  return (
    <div
      className="relative shrink-0"
      style={{ width: PILE_BOX_WIDTH, height: PILE_BOX_HEIGHT }}
    >
      {pile.cards.map((card, i) => (
        <div
          key={card.id}
          role="img"
          aria-label={names.card(card)}
          className={`absolute rounded-[6px] shadow-[0_3px_8px_rgba(0,0,0,0.35)] ${
            i === last && pile.topIsCurrent && holds
              ? 'ring-3 ring-saffron'
              : ''
          }`}
          style={{ left: i * PILE_DX, top: i * PILE_DY }}
        >
          <CardFace card={card} width={PILE_CARD} className="block" />
        </div>
      ))}
      {pile.waiting && pile.cards.length < PILE_MAX && (
        <div
          role="img"
          aria-label={t('table.slot', { name })}
          className="absolute rounded-[7px] border-2 border-dashed border-white/55"
          style={{
            left: pile.cards.length * PILE_DX,
            top: pile.cards.length * PILE_DY,
            width: PILE_CARD,
            height: PILE_HEIGHT,
          }}
        />
      )}
    </div>
  );
}

function SeatLabel({
  view,
  id,
  avatarClass,
  thinking,
  stacked,
}: {
  readonly view: FapFapView;
  readonly id: string;
  readonly avatarClass: string;
  readonly thinking: boolean;
  readonly stacked?: boolean;
}) {
  const { t } = useI18n();
  const names = useNames();
  const seat = view.seats.find((s) => s.id === id);
  const count = seat?.handCount ?? 0;
  const name = names.player(id);
  const robot = id !== PLAYER_ID;
  return (
    <div
      className={
        stacked === true
          ? 'flex flex-col items-end gap-1 text-right'
          : 'flex h-8 items-center gap-1.5'
      }
    >
      <span
        className={`flex size-7 shrink-0 items-center justify-center rounded-full font-title text-[15px] ${avatarClass} ${
          thinking ? 'ring-3 ring-saffron motion-safe:animate-pulse' : ''
        }`}
        aria-hidden="true"
      >
        {name.charAt(0)}
      </span>
      <div className="leading-tight whitespace-nowrap">
        <div
          className={`text-[13px] font-black ${robot ? '' : 'text-gold-light'}`}
        >
          {name}
        </div>
        <div className="text-[11px] font-bold text-felt-ink">
          {t('table.tricksWon', { count: tricksWonBy(view, id) })}
        </div>
      </div>
      {robot && (
        <div
          className="ml-1 flex"
          role="img"
          aria-label={t('table.cardsLeft', { name, count })}
        >
          {Array.from({ length: count }, (_, i) => (
            <CardBack
              key={i}
              width={BACK_CARD}
              className={i > 0 ? '-ml-1.5' : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Seat({
  view,
  trick,
  holder,
  id,
  avatarClass,
  thinking,
}: {
  readonly view: FapFapView;
  readonly trick: Trick | null;
  readonly holder: string | null;
  readonly id: string;
  readonly avatarClass: string;
  readonly thinking: boolean;
}) {
  const names = useNames();
  const label = (
    <SeatLabel
      view={view}
      id={id}
      avatarClass={avatarClass}
      thinking={thinking}
      stacked={id === PLAYER_ID}
    />
  );
  const pile = (
    <PileView
      pile={pileOf(view, trick, id)}
      holds={holder === id}
      name={names.player(id)}
    />
  );
  // Le joueur a son nom à gauche de sa pile : la hauteur reste pour sa main.
  if (id === PLAYER_ID) {
    return (
      <div className="relative">
        <div className="absolute top-0 right-full mr-2.5">{label}</div>
        {pile}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      {label}
      {pile}
    </div>
  );
}

// Le tapis : Ebo en haut à gauche, Nana en haut à droite, le joueur en bas
// au centre ; le motif demandé et le contrôle au milieu.
function Felt({
  view,
  trick,
  thinking,
}: {
  readonly view: FapFapView;
  readonly trick: Trick | null;
  readonly thinking: string | null;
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
    <section className="felt mx-3 mt-2 flex shrink-0 flex-col rounded-[28px] border-3 border-felt-rim px-2.5 pt-2 pb-2.5">
      <div className="flex justify-between">
        <Seat
          view={view}
          trick={trick}
          holder={holder}
          id={EBO_ID}
          avatarClass="bg-royal"
          thinking={thinking === EBO_ID}
        />
        <Seat
          view={view}
          trick={trick}
          holder={holder}
          id={NANA_ID}
          avatarClass="bg-coral"
          thinking={thinking === NANA_ID}
        />
      </div>
      <div className="flex flex-col items-center gap-1 py-1.5">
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
        <div className="min-h-5 px-2 text-center text-[13px] font-extrabold text-gold-light">
          {caption}
        </div>
      </div>
      <div className="flex justify-center">
        <Seat
          view={view}
          trick={trick}
          holder={holder}
          id={PLAYER_ID}
          avatarClass="bg-saffron text-on-saffron"
          thinking={false}
        />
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
      <div className="px-4 pt-2.5 text-center" aria-live="polite">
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
        className="flex items-center justify-center gap-2 px-4 pt-2.5 text-[15px] font-extrabold text-soft"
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
    <div className="px-4 pt-2.5 text-center text-[15px] font-extrabold text-soft">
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
    <div className="flex grow items-center justify-center gap-1 px-4 pt-4">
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

// La table est dessinée pour 390 x 844. Dans l'application Reddit, les barres
// laissent moins de hauteur au plein écran : la table entière est alors
// réduite d'un même facteur pour tenir sans défiler. La hauteur minimale
// rend à la main la place libre quand la table tient.
function useFitToHeight(active: boolean): {
  readonly outer: RefObject<HTMLDivElement | null>;
  readonly inner: RefObject<HTMLDivElement | null>;
} {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = outer.current;
    const content = inner.current;
    if (!active || box === null || content === null) return;
    const measure = () => {
      const available = box.clientHeight;
      // Sans hauteur minimale, la colonne prend sa hauteur naturelle.
      content.style.minHeight = '0px';
      const needed = content.offsetHeight;
      const scale = fitScale(available, needed);
      content.style.minHeight = `${available / scale}px`;
      content.style.transform = scale < 1 ? `scale(${scale})` : '';
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    for (const child of Array.from(content.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [active]);
  return { outer, inner };
}

export function Table({
  deal,
  game,
  submitter,
  onLeaderboard,
  loggedIn,
}: {
  readonly deal: DailyDeal;
  readonly game: DailyGame;
  readonly submitter: Submitter;
  readonly onLeaderboard: () => void;
  readonly loggedIn: boolean;
}) {
  const { t } = useI18n();
  const names = useNames();
  const snapshot = useSyncExternalStore(game.subscribe, game.getSnapshot);
  const submit = useSyncExternalStore(
    submitter.subscribe,
    submitter.getSnapshot
  );
  const { view, legalCardIds, shownTrick, thinking } = snapshot;
  const [selected, setSelected] = useState<string | null>(null);
  const [nudge, setNudge] = useState<string | null>(null);
  // Les règles s'ouvrent seules à la première visite.
  const howTo = useHowTo(true);

  // start() n'agit qu'une fois, même si React lance l'effet deux fois.
  useEffect(() => game.start(), [game]);

  // Une carte choisie qui n'est plus jouable n'est plus choisie.
  const picked =
    selected !== null && legalCardIds.includes(selected) ? selected : null;
  const trick = displayedTrick(view, shownTrick);
  const finished = view.phase === 'finished' && shownTrick === null;

  // La manche finie, la partie part au serveur. submit() ne l'envoie qu'une
  // fois, même si l'effet se relance.
  useEffect(() => {
    if (finished) submitter.submit();
  }, [finished, submitter]);

  const result = view.result;
  const showResult = finished && result !== null;
  const { outer, inner } = useFitToHeight(!showResult);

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

  if (showResult) {
    return (
      <Result
        deal={deal}
        outcome={{
          won: result.outcome === 'win' && result.players.includes(PLAYER_ID),
          winnerId: result.players[0] ?? null,
          reason: result.reason,
          claim: result.claim,
          double: result.stakeMultiplier > 1,
        }}
        submit={submit}
        onRetry={submitter.submit}
        onLeaderboard={onLeaderboard}
        loggedIn={loggedIn}
      />
    );
  }

  return (
    <div
      ref={outer}
      className="relative mx-auto h-full max-w-[480px] overflow-hidden bg-night"
    >
      <div ref={inner} className="flex origin-top flex-col bg-night">
        <Header
          dayKey={deal.dayKey}
          tier={deal.difficulty.tier}
          trickNumber={Math.min(trick?.number ?? 1, 5)}
          onHowTo={howTo.show}
        />
        <Felt view={view} trick={trick} thinking={thinking} />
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
        <div className="px-4 pt-1 pb-3 text-center text-[12px] font-bold text-muted">
          {view.phase === 'finished'
            ? ''
            : picked === null
              ? t('table.tapHint')
              : t('table.tapAgain')}
        </div>
      </div>
      {/* Hors de la table réduite : les règles gardent leur taille et
          défilent dans tout l'écran. */}
      {howTo.open && <HowToPlay onClose={howTo.close} />}
    </div>
  );
}
