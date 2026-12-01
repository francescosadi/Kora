import { useMemo, useState, type ReactNode } from 'react';
import { I18nContext, type I18n } from './context';
import { initialLang, translate, type Lang } from './core';

// La langue part de celle du navigateur. Celle que le joueur a enregistrée
// arrive ensuite avec /api/today ; un choix au bouton FR / EN est envoyé au
// serveur par onChoose.
export function I18nProvider({
  children,
  onChoose,
}: {
  readonly children: ReactNode;
  readonly onChoose?: (lang: Lang) => void;
}) {
  const [lang, setLang] = useState<Lang>(() =>
    initialLang(globalThis.navigator?.language)
  );
  const value = useMemo<I18n>(
    () => ({
      lang,
      setLang,
      choose: (next) => {
        setLang(next);
        onChoose?.(next);
      },
      t: (key, vars) => translate(lang, key, vars),
    }),
    [lang, onChoose]
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
