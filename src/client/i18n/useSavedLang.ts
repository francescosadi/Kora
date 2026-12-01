// La langue enregistrée par le joueur, si le serveur en connaît une. La page
// s'affiche tout de suite dans la langue du navigateur, puis bascule.

import { useEffect } from 'react';
import { fetchToday } from '../api';
import { useI18n } from './context';

export function useSavedLang(): void {
  const { setLang } = useI18n();
  useEffect(() => {
    let active = true;
    void fetchToday().then((response) => {
      if (active && response.ok && response.data.lang !== null) {
        setLang(response.data.lang);
      }
    });
    return () => {
      active = false;
    };
  }, [setLang]);
}
