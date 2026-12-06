import { describe, expect, it } from 'vitest';
import { tierName } from '../../shared/share';
import { flatKeys, initialLang, translate } from './core';

describe('les traductions', () => {
  it('nomment les niveaux comme le texte de partage et le titre du post', () => {
    for (const lang of ['en', 'fr'] as const) {
      for (const tier of [1, 2, 3, 4, 5, 6, 7] as const) {
        expect(translate(lang, `difficulty.${tier}`)).toBe(
          tierName(lang, tier)
        );
      }
    }
  });

  it('ont exactement les mêmes clés en anglais et en français', () => {
    expect(flatKeys('fr')).toEqual(flatKeys('en'));
  });

  it('remplacent les variables', () => {
    expect(translate('en', 'table.takesTrick', { name: 'Ebo' })).toBe(
      'Ebo takes the trick'
    );
    expect(translate('fr', 'table.trick', { number: 3 })).toBe('Pli 3 / 5');
  });

  it('laissent visible une variable oubliée', () => {
    expect(translate('en', 'table.takesTrick')).toBe(
      '{{name}} takes the trick'
    );
  });

  it('partent du français seulement si la langue du navigateur commence par « fr »', () => {
    expect(initialLang('fr-CM')).toBe('fr');
    expect(initialLang('FR')).toBe('fr');
    expect(initialLang('en-US')).toBe('en');
    expect(initialLang('de-DE')).toBe('en');
    expect(initialLang(undefined)).toBe('en');
  });
});
