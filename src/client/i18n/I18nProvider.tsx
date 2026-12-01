import { useMemo, useState, type ReactNode } from 'react';
import { I18nContext, type I18n } from './context';
import { initialLang, translate, type Lang } from './core';

// Le choix de langue reste en mémoire pour l'instant ; il sera gardé côté
// serveur plus tard.
export function I18nProvider({ children }: { readonly children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() =>
    initialLang(globalThis.navigator?.language)
  );
  const value = useMemo<I18n>(
    () => ({ lang, setLang, t: (key, vars) => translate(lang, key, vars) }),
    [lang]
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
