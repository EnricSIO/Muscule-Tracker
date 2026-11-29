/* Minuteur de repos (persisté : survit à un rechargement de la page). */
import { state } from './store';

const TIMER_KEY = 'muscu.timer';

export interface Timer { end: number; total: number; next: string }

let timer: Timer | null = (() => { try { return JSON.parse(localStorage.getItem(TIMER_KEY) || 'null'); } catch { return null; } })();
let fired = false;
let audioCtx: AudioContext | null = null;
const listeners = new Set<() => void>();

export const getTimer = (): Timer | null => timer;
export const onTimerChange = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

function persist() {
  try { timer ? localStorage.setItem(TIMER_KEY, JSON.stringify(timer)) : localStorage.removeItem(TIMER_KEY); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}

export function startTimer(sec: number, next = ''): void {
  timer = { end: Date.now() + sec * 1000, total: sec * 1000, next };
  fired = false;
  persist();
}
export function stopTimer(): void { timer = null; persist(); }
export function addTimer(sec: number): void {
  if (!timer) return;
  timer.end += sec * 1000;
  timer.total = Math.max(1000, timer.total + sec * 1000);
  if (timer.end > Date.now()) fired = false;
  persist();
}

/** iOS n'autorise le son qu'après un geste : on prépare l'audio au premier toucher. */
export function unlockAudio(): void {
  if (audioCtx || !state.settings.sound) return;
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AC();
  } catch { /* ignore */ }
}

function beep() {
  if (!state.settings.sound) return;
  try {
    unlockAudio();
    const ctx = audioCtx;
    if (!ctx) return;
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.2);
    });
  } catch { /* ignore */ }
}

/** Appelé régulièrement par l'interface : déclenche le signal sonore à la fin du repos. */
export function checkTimer(): void {
  if (!timer) return;
  const left = timer.end - Date.now();
  if (left <= 0 && !fired) {
    fired = true;
    beep();
    try { navigator.vibrate?.([250, 120, 250]); } catch { /* ignore */ }
  }
  if (left < -90000) stopTimer();
}
