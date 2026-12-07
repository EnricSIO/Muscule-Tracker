/* Navigation, minuteur de repos et messages : présents sur tous les écrans. */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { addTimer, checkTimer, getTimer, onTimerChange, stopTimer } from '../state/timer';
import { go, state, ui, type View } from '../state/store';
import { mmss } from '../state/format';
import { Icon, type IconName } from './Icon';

const NAV: [View, IconName, string][] = [
  ['today', 'dumbbell', 'Séance'],
  ['program', 'list', 'Programme'],
  ['progress', 'chart', 'Progrès'],
  ['more', 'user', 'Profil'],
];
const NAV_OF: Partial<Record<View, View>> = {
  summary: 'today', science: 'more', programs: 'program', generate: 'program', history: 'progress', stats: 'progress',
};

export function Nav() {
  const current = NAV_OF[ui.view] || ui.view;
  return (
    <nav className="nav" id="nav">
      <div className="nav-brand" aria-hidden="true">Muscu Log</div>
      {NAV.map(([v, ico, label]) => (
        <button key={v} data-v={v} aria-current={current === v ? 'page' : undefined} className={current === v ? 'on' : ''} onClick={() => { if (v === 'progress') ui.exName = null; go(v); }}>
          <Icon name={ico} />{label}
        </button>
      ))}
    </nav>
  );
}

/** Se redessine 4 fois par seconde tant qu'il est visible. */
function useTick(active: boolean) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => { checkTimer(); set((n) => n + 1); }, 250);
    return () => clearInterval(id);
  }, [active]);
}

/** Repos dans la carte de séance : compte à rebours, barre de durée exacte, ±. Le bouton Valider reste visible. */
export function RestPanel({ current }: { current?: string } = {}) {
  const timer = useSyncExternalStore(onTimerChange, getTimer);
  useTick(!!timer);
  if (!timer) return null;
  const left = timer.end - Date.now();
  const over = left <= 0;
  return (
    <div id="timer" className={`rest ${over ? 'over' : ''}`} role="region" aria-label="Minuteur de repos">
      <div className="rest-top">
        <span className="rest-label">{over ? 'C\'est reparti' : 'Repos'}</span>
        <span id="timer-t" className="rest-t" role="timer">{over ? `+${mmss(-left)}` : mmss(left)}</span>
        <button className="tbtn" aria-label="Retirer 15 secondes" onClick={() => addTimer(-15)}>−15</button>
        <button className="tbtn" aria-label="Ajouter 30 secondes" onClick={() => addTimer(30)}>+30</button>
        <button className="tbtn" onClick={stopTimer} aria-label="Arrêter le minuteur"><Icon name="close" size="sm" /></button>
      </div>
      <div className="rest-track"><div id="timer-fill" className="rest-fill" style={{ width: over ? '100%' : `${Math.min(100, (1 - left / timer.total) * 100)}%` }} /></div>
      {/* La série suivante du même exercice est déjà surlignée : on n'annonce que les changements d'exercice */}
      {timer.next && !(current && timer.next.startsWith(`${current} · série`)) && <div id="timer-next" className="small" style={{ marginTop: 6 }}>Ensuite : {timer.next}</div>}
      {/* Annonce unique pour les lecteurs d'écran : pas de décompte seconde par seconde */}
      <span className="sr-only" aria-live="assertive">{over ? 'Repos terminé' : ''}</span>
    </div>
  );
}

/** Hors de l'écran de séance : une pastille compacte qui ramène à la séance. */
export function TimerBar() {
  const timer = useSyncExternalStore(onTimerChange, getTimer);
  useTick(!!timer);
  if (!timer || (state.active && ui.view === 'today')) return null;
  const left = timer.end - Date.now();
  const over = left <= 0;
  return (
    <div className={`timer-pill ${over ? 'over' : ''}`} role="region" aria-label="Minuteur de repos">
      <button className="go" onClick={() => go('today')}>{over ? 'C\'est reparti' : 'Repos'} <span className="t" role="timer">{over ? `+${mmss(-left)}` : mmss(left)}</span></button>
      <button className="x" onClick={stopTimer} aria-label="Arrêter le minuteur"><Icon name="close" size="sm" /></button>
      <span className="sr-only" aria-live="assertive">{over ? 'Repos terminé' : ''}</span>
    </div>
  );
}

/** Chrono de la séance en cours. */
export function Elapsed({ start }: { start: number }) {
  useTick(true);
  return <div className="elapsed" id="elapsed">{mmss(Date.now() - start)}</div>;
}

/** Zone de message toujours présente, pour que les lecteurs d'écran annoncent chaque nouveau message. */
export function Toast() {
  return (
    <div role="status" aria-live="polite" aria-atomic="true">
      {ui.toast ? <div id="toast" className="toast">{ui.toast}</div> : null}
    </div>
  );
}
