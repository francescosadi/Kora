import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { I18nContext } from '../i18n/context';
import { flatKeys, translate, type Lang, type MessageKey } from '../i18n/core';
import { HowToPlay } from './HowToPlay';

function render(lang: Lang): string {
  return renderToStaticMarkup(
    createElement(
      I18nContext.Provider,
      {
        value: {
          lang,
          setLang: () => undefined,
          choose: () => undefined,
          t: (key, vars) => translate(lang, key, vars),
        },
      },
      createElement(HowToPlay, { onClose: () => undefined })
    )
  );
}

// Le HTML échappe les apostrophes : on compare au texte échappé.
const escaped = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/'/g, '&#x27;');

describe('le panneau « Comment jouer »', () => {
  it('a tous ses textes, différents, en anglais et en français', () => {
    const keys: readonly MessageKey[] = [
      'howTo.close',
      'howTo.closeLabel',
      'howTo.controlBody',
      'howTo.controlTitle',
      'howTo.followBody',
      'howTo.followTitle',
      'howTo.intro',
      'howTo.koraBody',
      'howTo.koraTitle',
      'howTo.lastBody',
      'howTo.lastTitle',
      'howTo.open',
      'howTo.title',
    ];
    for (const lang of ['en', 'fr'] as const) {
      expect(flatKeys(lang).filter((key) => key.startsWith('howTo.'))).toEqual(
        keys
      );
    }
    for (const key of keys) {
      const en = translate('en', key);
      const fr = translate('fr', key);
      expect(en).not.toBe(key);
      expect(fr).not.toBe(key);
      expect(fr).not.toBe(en);
    }
  });

  it('montre les quatre points, illustrés de cartes, dans les deux langues', () => {
    for (const lang of ['en', 'fr'] as const) {
      const html = render(lang);
      expect(html.match(/<li /g)?.length).toBe(4);
      for (const key of [
        'howTo.title',
        'howTo.followTitle',
        'howTo.controlTitle',
        'howTo.lastTitle',
        'howTo.koraTitle',
      ] as const) {
        expect(html).toContain(escaped(translate(lang, key)));
      }
      // Des cartes dessinées en SVG, pas des caractères d'enseignes.
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/[♠-♧]/);
    }
  });
});
