// Le classement ouvert directement depuis le post (bouton du Splash). Le
// bouton retour referme la vue étendue.

import './index.css';
import './fonts';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { postLang } from './api';
import { I18nProvider } from './i18n/I18nProvider';
import { StandaloneLeaderboard } from './screens/Leaderboard';

const saveLang = (lang: 'en' | 'fr') => void postLang(lang);

const root = document.getElementById('root');
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <I18nProvider onChoose={saveLang}>
        <StandaloneLeaderboard />
      </I18nProvider>
    </StrictMode>
  );
}
