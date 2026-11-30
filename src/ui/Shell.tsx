/* Navigation, minuteur de repos et messages : présents sur tous les écrans. */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { addTimer, checkTimer, getTimer, onTimerChange, stopTimer } from '../state/timer';
import { go, ui, type View } from '../state/store';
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
      {NAV.map(([v, ico, label]) => (
        <button key={v} data-v={v} className={current === v ? 'on' : ''} onClick={() => { if (v === 'progress') ui.exName = null; go(v); }}>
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

export function TimerBar() {
  const timer = useSyncExternalStore(onTimerChange, getTimer);
  useTick(!!timer);
  if (!timer) return null;
  const left = timer.end - Date.now();
  const over = left <= 0;
  return (
    <div id="timer" className={`timer ${over ? 'over' : ''}`} role="timer" aria-live="polite">
      <div className="timer-bar"><div id="timer-fill" style={{ width: over ? '100%' : `${Math.min(100, (1 - left / timer.total) * 100)}%` }} /></div>
      <div className="timer-row">
        <span className="timer-label">Repos</span>
        <span id="timer-t" className="timer-t">{over ? `C'est reparti ! +${mmss(-left)}` : mmss(left)}</span>
        <button className="tbtn" onClick={() => addTimer(-15)}>−15</button>
        <button className="tbtn" onClick={() => addTimer(30)}>+30</button>
        <button className="tbtn" onClick={stopTimer} aria-label="Arrêter le minuteur"><Icon name="close" size="sm" /></button>
      </div>
      {timer.next && <div id="timer-next" className="timer-next">Ensuite : {timer.next}</div>}
    </div>
  );
}

/** Chrono de la séance en cours. */
export function Elapsed({ start }: { start: number }) {
  useTick(true);
  return <div className="elapsed" id="elapsed">{mmss(Date.now() - start)}</div>;
}

export function Toast() {
  if (!ui.toast) return null;
  return <div id="toast" className="toast">{ui.toast}</div>;
}
