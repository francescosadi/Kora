import './index.css';
import './fonts';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createDailyDeal, DEV_SEED_SECRET, utcDayKey } from '../shared/daily';
import { createDailyGame } from './game/dailyGame';
import { wait, yieldToUi } from './game/timing';
import { I18nProvider } from './i18n/I18nProvider';
import { Table } from './screens/Table';

// Pas encore de serveur : la donne est tirée ici avec le secret de
// développement. Le serveur fournira la graine du jour plus tard.
const deal = createDailyDeal(utcDayKey(new Date()), DEV_SEED_SECRET);

// Créée une seule fois, hors de React : voir game/dailyGame.ts.
const game = createDailyGame(deal, { wait, yieldToUi, trickPauseMs: 1200 });

const root = document.getElementById('root');
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <I18nProvider>
        <Table deal={deal} game={game} />
      </I18nProvider>
    </StrictMode>
  );
}
