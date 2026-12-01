import './index.css';
import './fonts';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { utcDayKey } from '../shared/week';
import { I18nProvider } from './i18n/I18nProvider';
import { Splash } from './screens/Splash';

const root = document.getElementById('root');
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <I18nProvider>
        <Splash dayKey={utcDayKey(new Date())} />
      </I18nProvider>
    </StrictMode>
  );
}
