import { createContext, useContext } from 'react';
import { translate, type Lang, type MessageKey, type Vars } from './core';

export type I18n = {
  readonly lang: Lang;
  readonly setLang: (lang: Lang) => void;
  readonly t: (key: MessageKey, vars?: Vars) => string;
};

export const I18nContext = createContext<I18n>({
  lang: 'en',
  setLang: () => undefined,
  t: (key, vars) => translate('en', key, vars),
});

// Le petit hook de traduction : const { t, lang } = useI18n().
export function useI18n(): I18n {
  return useContext(I18nContext);
}
