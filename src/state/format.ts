/* Petites fonctions d'affichage partagées par les écrans. */
import { REFS } from '../engine/science';
import { isNum } from '../engine/util';
import type { SetLog, Exercise } from '../engine/types';

export const DAY = 86400000;
export const WEEK = 7 * DAY;

export const fmt = (n: number): string => (Math.round(n * 100) / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
export const r1 = (x: number): string => fmt(Math.round(x * 10) / 10);
/** Nombre saisi au clavier (accepte la virgule). */
export const num = (v: unknown, d = 0): number => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : d; };
export const norm = (s: string | undefined | null): string => String(s || '').trim().toLowerCase();

export const dateLabel = (ts: number, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }): string =>
  new Date(ts).toLocaleDateString('fr-FR', opts);
export function startOfWeek(ts: number): number {
  const d = new Date(ts); d.setHours(0, 0, 0, 0);
  const wd = (d.getDay() + 6) % 7; // lundi = 0
  return d.getTime() - wd * DAY;
}
export function startOfDay(ts: number): number { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
export function dayKey(ts: number): string { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; }
export function daysAgo(ts: number): string {
  const d = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / DAY);
  return d === 0 ? " · aujourd'hui" : d === 1 ? ' · hier' : ` · il y a ${d} j`;
}

export const mmss = (ms: number): string => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const mmssRest = (s: number): string => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : `${s} s`);
export function duration(ms: number): string {
  const m = Math.round(ms / 60000);
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`;
}

export function repsLabel(reps: number[]): string {
  return reps.every((r) => r === reps[0]) ? `${reps.length}×${reps[0]}` : reps.join('/');
}
export function weightLabel(w: number, ex?: Partial<Exercise> | null): string {
  if (ex && ex.bw) return w > 0 ? `PDC + ${fmt(w)} kg` : 'PDC';
  if (w > 0) return `${fmt(w)} kg`;
  return ex && (ex.increment || 0) > 0 ? 'charge ?' : 'PDC';
}
export function setsLabel(sets: SetLog[]): string {
  const ws = [...new Set(sets.map((s) => s.weight))];
  let out = ws.length === 1
    ? `${weightLabel(ws[0])} · ${sets.map((s) => s.reps).join('/')}`
    : sets.map((s) => `${fmt(s.weight)}×${s.reps}`).join(', ');
  if (sets.some((s) => isNum(s.rir))) out += ` · RIR ${sets.map((s) => (isNum(s.rir) ? s.rir : '–')).join('/')}`;
  return out;
}
/** "Auteur et al. (2017)" à partir d'une référence complète. */
export const refShort = (k: string): string => { const r = REFS[k] || ''; const m = r.match(/^.*?\(\d{4}\)/); return m ? m[0] : r; };
export const refsLine = (refs: string[] | undefined): string => (refs || []).map(refShort).join(' · ');
