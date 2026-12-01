// Les deux langues de Kora, sans bibliothèque : des fichiers JSON aux mêmes
// clés, et des variables au format {{nom}}, comme dans le kit.

import en from './en.json';
import fr from './fr.json';

export type Lang = 'en' | 'fr';

// Dans l'ordre du bouton : FR / EN.
export const LANGS: readonly Lang[] = ['fr', 'en'];

// Codes affichés sur le bouton de langue.
export const LANG_CODES: Readonly<Record<Lang, string>> = {
  en: 'EN',
  fr: 'FR',
};

type Messages = typeof en;

// Toutes les clés de en.json, sous la forme « table.yourTurn ». Le français
// doit avoir la même forme : sinon, la ligne DICTIONARIES ne compile pas.
type Leaves<T> = {
  [K in keyof T & string]: T[K] extends string
    ? K
    : T[K] extends object
      ? `${K}.${Leaves<T[K]>}`
      : never;
}[keyof T & string];

export type MessageKey = Leaves<Messages>;

export type Vars = Readonly<Record<string, string | number>>;

const DICTIONARIES: Readonly<Record<Lang, Messages>> = { en, fr };

// Chaque dictionnaire, aplati une fois en « clé pointée → texte ».
function flatten(
  node: unknown,
  prefix: string,
  out: Map<string, string>
): Map<string, string> {
  if (typeof node === 'string') {
    out.set(prefix, node);
  } else if (typeof node === 'object' && node !== null) {
    for (const [key, value] of Object.entries(node)) {
      flatten(value, prefix === '' ? key : `${prefix}.${key}`, out);
    }
  }
  return out;
}

const FLAT: Readonly<Record<Lang, Map<string, string>>> = {
  en: flatten(DICTIONARIES.en, '', new Map()),
  fr: flatten(DICTIONARIES.fr, '', new Map()),
};

export function flatKeys(lang: Lang): string[] {
  return [...FLAT[lang].keys()].sort();
}

export function translate(
  lang: Lang,
  key: MessageKey,
  vars: Vars = {}
): string {
  // Une clé absente en français retombe sur l'anglais, puis sur la clé
  // elle-même : un oubli se voit à l'écran sans rien casser.
  const text = FLAT[lang].get(key) ?? FLAT.en.get(key) ?? key;
  return text.replace(/\{\{(\w+)\}\}/g, (whole, name: string) => {
    const value = vars[name];
    return value === undefined ? whole : String(value);
  });
}

// La langue de départ suit celle du navigateur : français si elle commence
// par « fr », anglais sinon.
export function initialLang(language: string | undefined): Lang {
  return language?.toLowerCase().startsWith('fr') === true ? 'fr' : 'en';
}

// en-GB écrit « Saturday 28 Nov », comme la maquette.
const LOCALES: Readonly<Record<Lang, string>> = { en: 'en-GB', fr: 'fr-FR' };

export function localeOf(lang: Lang): string {
  return LOCALES[lang];
}

// Une date du jour (en UTC) écrite dans la langue choisie.
export function formatDay(
  lang: Lang,
  date: Date,
  options: Intl.DateTimeFormatOptions
): string {
  const text = new Intl.DateTimeFormat(LOCALES[lang], {
    ...options,
    timeZone: 'UTC',
  }).format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}
