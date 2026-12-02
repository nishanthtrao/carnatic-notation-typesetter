/*
 * Carnatic Music Notation Typesetter — entry point
 * SPDX-License-Identifier: GPL-2.0-only
 */
import { StrictMode } from 'react';
import { setupOffline } from './lib/install';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { ToastProvider } from './components/Toast';
import { desk } from './lib/desktop';
import { startGlass } from './lib/glass';
import { startCqFallback } from './lib/cqFallback';
import './styles/fonts.css';
import './styles/notation.css';
import './styles/app.css';
import './styles/glass.css';

if (desk) document.documentElement.classList.add('is-desktop', 'platform-' + desk.platform);
setupOffline(!!desk);
startGlass();
startCqFallback();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>,
);
