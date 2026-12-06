// Le texte à partager, et le titre du post du jour. Le serveur s'en sert pour
// publier le commentaire du joueur, le client pour l'afficher et le copier :
// ce fichier garde donc ses propres mots, en anglais et en français.
//
// Le texte dit le jour, la difficulté, l'issue et la série, puis une lettre
// par pli : gagné ou perdu. Il ne nomme jamais une carte, pour ne rien
// dévoiler à ceux qui n'ont pas encore joué.

import type { DayResult, Lang } from './api';
import type { FapFapReason } from './engine/fapfap/src/index';
import { parseDayKey, type DayKey, type Weekday } from './week';

// Une donne se joue en cinq plis au plus.
export const SHARE_TRICKS = 5;

export type TrickMark = 'won' | 'lost' | 'none';

type Words = {
  readonly locale: string;
  readonly tiers: Readonly<Record<Weekday, string>>;
  readonly players: { readonly ebo: string; readonly nana: string };
  readonly won: Readonly<Record<FapFapReason, string>>;
  readonly lost: (name: string) => string;
  readonly noWinner: string;
  readonly streak: (count: number) => string;
  readonly marks: Readonly<Record<TrickMark, string>>;
  readonly invite: string;
};

const WORDS: Readonly<Record<Lang, Words>> = {
  en: {
    // en-GB écrit « Tue 1 Dec », comme la maquette.
    locale: 'en-GB',
    tiers: {
      1: 'gentle',
      2: 'easy',
      3: 'medium',
      4: 'tricky',
      5: 'tough',
      6: 'hard',
      7: 'fearsome',
    },
    players: { ebo: 'Ebo', nana: 'Nana' },
    won: {
      last_trick: 'Won on the last trick',
      kora_start: 'Won with an opening Kora',
      kora_end: 'Won with a closing Kora',
      claim: 'Won on the deal',
      reboxe: 'Won on tied claims',
      cancelled: 'Deal cancelled',
    },
    lost: (name) => `Lost to ${name}`,
    noWinner: 'Deal cancelled',
    streak: (count) => (count === 1 ? '1-day streak' : `${count}-day streak`),
    marks: { won: 'W', lost: 'L', none: '-' },
    invite: 'Can you beat Ebo and Nana?',
  },
  fr: {
    locale: 'fr-FR',
    tiers: {
      1: 'tranquille',
      2: 'facile',
      3: 'moyen',
      4: 'corsé',
      5: 'coriace',
      6: 'difficile',
      7: 'redoutable',
    },
    players: { ebo: 'Ebo', nana: 'Nana' },
    won: {
      last_trick: 'Gagné au dernier pli',
      kora_start: 'Gagné par un Kora de départ',
      kora_end: 'Gagné par un Kora de fin',
      claim: 'Gagné à la distribution',
      reboxe: 'Gagné sur revendications à égalité',
      cancelled: 'Donne annulée',
    },
    lost: (name) => `Perdu contre ${name}`,
    noWinner: 'Donne annulée',
    streak: (count) =>
      count === 1 ? 'série de 1 jour' : `série de ${count} jours`,
    marks: { won: 'G', lost: 'P', none: '-' },
    invite: 'Sauras-tu battre Ebo et Nana ?',
  },
};

// Le nom d'un niveau de difficulté, dans une langue.
export function tierName(lang: Lang, tier: Weekday): string {
  return WORDS[lang].tiers[tier];
}

// Une date du jour (en UTC), « Tue 1 Dec » ou « Mar. 1 déc. ».
export function shortDay(lang: Lang, dayKey: DayKey): string {
  const text = new Intl.DateTimeFormat(WORDS[lang].locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(parseDayKey(dayKey));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Les cinq plis du joueur. Une manche finie plus tôt laisse des plis vides.
export function trickMarks(result: Pick<DayResult, 'tricks'>): TrickMark[] {
  return Array.from({ length: SHARE_TRICKS }, (_, i) => {
    const line = result.tricks[i];
    if (line === undefined) return 'none';
    return line.won ? 'won' : 'lost';
  });
}

export type ShareInput = {
  readonly dayKey: DayKey;
  readonly tier: Weekday;
  readonly result: DayResult;
  readonly streak: number;
};

function outcomeText(words: Words, result: DayResult): string {
  if (result.won) return words.won[result.reason];
  if (result.winnerId === 'ebo') return words.lost(words.players.ebo);
  if (result.winnerId === 'nana') return words.lost(words.players.nana);
  return words.noWinner;
}

// Les trois lignes du partage : le résumé, les plis, l'invitation.
export function shareLines(lang: Lang, input: ShareInput): string[] {
  const words = WORDS[lang];
  const headline = [
    'Kora',
    shortDay(lang, input.dayKey),
    words.tiers[input.tier],
    outcomeText(words, input.result),
    words.streak(input.streak),
  ].join(' · ');
  const marks = trickMarks(input.result)
    .map((mark) => words.marks[mark])
    .join(' ');
  return [headline, marks, words.invite];
}

// Le texte copié : une ligne par ligne.
export function shareText(lang: Lang, input: ShareInput): string {
  return shareLines(lang, input).join('\n');
}

// Le commentaire publié sur Reddit : en Markdown, une ligne seule ne passe
// pas à la ligne, d'où la ligne vide entre chaque.
export function commentText(lang: Lang, input: ShareInput): string {
  return shareLines(lang, input).join('\n\n');
}

// Le titre du post du jour, toujours en anglais : « Kora · Tue 1 Dec · easy ».
export function dailyPostTitle(dayKey: DayKey, tier: Weekday): string {
  return ['Kora', shortDay('en', dayKey), tierName('en', tier)].join(' · ');
}
