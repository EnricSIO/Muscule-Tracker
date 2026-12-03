/* Démarrage de l'app. */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import * as logic from './state/logic';
import * as store from './state/store';
import * as Sync from './sync/sync';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import './styles.css';

if (store.state.active) store.ui.view = 'today';
logic.autoAdjustPlateaus();

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

Sync.init().catch((e) => console.warn('Sync init', e));

// Mode hors-ligne : service worker (mise à jour automatique)
registerSW({ immediate: true });
// Nettoie le cache de l'ancienne version (avant la migration React)
if ('caches' in window) {
  caches.keys().then((keys) => keys.filter((k) => k.startsWith('muscu-v')).forEach((k) => caches.delete(k))).catch(() => {});
}

// Accès pour les tests de bout en bout et le débogage (uniquement tes propres données)
Object.assign(window, { muscu: { store, logic, sync: Sync, get state() { return store.state; } } });
