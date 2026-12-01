import { Languages } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { LANG_CODES, LANGS } from '../i18n/core';

// Le bouton FR / EN, discret : la langue choisie ressort, l'autre reste en retrait.
export function LangToggle() {
  const { lang, setLang, t } = useI18n();
  const other = lang === 'fr' ? 'en' : 'fr';
  return (
    <button
      type="button"
      onClick={() => setLang(other)}
      aria-label={t('lang.switchTo')}
      title={t('lang.switchTo')}
      className="flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-extrabold text-muted hover:bg-panel focus-visible:outline-2 focus-visible:outline-saffron"
    >
      <Languages size={14} strokeWidth={2.5} aria-hidden="true" />
      {LANGS.map((code, i) => (
        <span key={code} className="flex items-center gap-1">
          {i > 0 && <span aria-hidden="true">/</span>}
          <span className={code === lang ? 'text-cream' : undefined}>
            {LANG_CODES[code]}
          </span>
        </span>
      ))}
    </button>
  );
}
