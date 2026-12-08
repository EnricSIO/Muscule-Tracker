/* ============================================================
   Échanges avec la montre (voir docs/WATCH_API.md).
   Pur : utilisé par l'Edge Function `watch` et par les tests.
   ============================================================ */
import { setRirBias } from './science';
import {
  computeTarget, deloadNow, groupIds, nextDay, planFor, processSession, restFor, rirBiasInfo, science, sessionPRs,
  type Ctx,
} from './coach';
import { isNum } from './util';
import { DEFAULT_SETTINGS } from './settings';
import type { Entry, Program, Session, SetLog, Settings, Target } from './types';

export interface WatchSet { w: number; r: number; rir?: number }
export interface WatchEx {
  id: string; n: string; bw: boolean; inc: number; rest: number; ss: string | null; sets: WatchSet[]; msg?: string;
}
export interface WatchPlan { v: 1; gen: number; dayId: string; dayName: string; deload: boolean; ex: WatchEx[] }

export interface WatchSession {
  v: 1; id: string; dayId: string | null; dayName?: string; start: number; end: number;
  hr?: { avg?: number; max?: number };
  entries: { exId: string; name?: string; sets: { weight: number; reps: number; rir?: number }[] }[];
}

export const KIND_SHORT: Record<Target['kind'], string> = {
  phase: 'Phase', reset: '↻ Relance', start: 'Nouveau', up: '↑ Charge', reps: '+ reps', retry: 'Consolide', down: '↓ Charge', deload: 'Décharge', max: 'Top', manual: 'Réglée',
};

const NAME_MAX = 24;
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Séances de la montre pas encore prises en compte par l'app (décharge, plateaux). */
export const unapplied = (c: Ctx): Session[] =>
  c.sessions.filter((s) => s.source === 'watch' && !(c.settings.watchApplied || []).includes(s.id));

/** Applique (en mémoire) les séances de la montre que l'app n'a pas encore vues. Modifie c. */
export function catchUp(c: Ctx): void {
  const todo = new Set(unapplied(c).map((s) => s.id));
  if (!todo.size) return;
  const all = c.sessions;
  c.sessions = all.filter((s) => !todo.has(s.id));
  for (const s of all.filter((x) => todo.has(x.id)).sort((a, b) => a.date - b.date)) {
    const prs = s.prs;
    processSession(c, s);
    if (prs) s.prs = prs; // les records ont déjà été calculés à l'arrivée
    c.settings.watchApplied = [...(c.settings.watchApplied || []), s.id].slice(-50);
  }
}

/** Prochaine séance pour la montre. Ne modifie pas c (travaille sur une copie). */
export function buildWatchPlan(c0: Ctx): WatchPlan | null {
  const c: Ctx = structuredClone(c0);
  catchUp(c);
  setRirBias(science(c) ? rirBiasInfo(c).bias : 0);
  const day = nextDay(c);
  if (!day || !day.exercises.length) return null;
  const gids = groupIds(day.exercises);
  const deload = deloadNow(c);
  return {
    v: 1, gen: c.now, dayId: day.id, dayName: cut(day.name, NAME_MAX), deload,
    ex: day.exercises.map((ex, i) => {
      const t = computeTarget(c, ex, planFor(c, ex));
      const inGroup = gids.filter((g) => g === gids[i]).length > 1;
      return {
        id: ex.id, n: cut(ex.name, NAME_MAX), bw: !!ex.bw, inc: ex.increment > 0 ? ex.increment : 2.5,
        rest: restFor(c, ex), ss: inGroup ? String.fromCharCode(65 + gids[i]) : null,
        sets: t.reps.map((r) => (isNum(t.rir) ? { w: t.weight, r, rir: t.rir } : { w: t.weight, r })),
        msg: KIND_SHORT[t.kind],
      };
    }),
  };
}

const num = (x: unknown, min: number, max: number): number | null => (isNum(x) && x >= min && x <= max ? x : null);

/** Vérifie une séance envoyée par la montre. Renvoie un message d'erreur, ou null si elle est valide. */
export function validateWatchSession(x: unknown): string | null {
  const s = x as WatchSession;
  if (!s || typeof s !== 'object') return 'body';
  if (s.v !== 1) return 'version';
  if (typeof s.id !== 'string' || !/^w-\d{10,16}$/.test(s.id)) return 'id';
  if (num(s.start, 1e12, 1e13) === null || num(s.end, 1e12, 1e13) === null || s.end < s.start) return 'dates';
  if (!Array.isArray(s.entries) || s.entries.length > 40) return 'entries';
  for (const e of s.entries) {
    if (!e || typeof e.exId !== 'string' || !Array.isArray(e.sets) || e.sets.length > 30) return 'entry';
    for (const st of e.sets) {
      if (num(st?.weight, -500, 1000) === null || num(st?.reps, 0, 200) === null) return 'set';
      if (st.rir !== undefined && num(st.rir, 0, 10) === null) return 'rir';
    }
  }
  return null;
}

/**
 * Transforme une séance de la montre en séance de l'app (records compris).
 * `deload` : la séance prévue était une décharge (calculé côté serveur).
 */
export function fromWatch(c0: Ctx, ws: WatchSession): Session {
  const c: Ctx = structuredClone(c0);
  catchUp(c);
  const day = c.program.days.find((d) => d.id === ws.dayId) || null;
  const nameOf = (exId: string, fallback?: string) => day?.exercises.find((e) => e.id === exId)?.name
    || c.program.days.flatMap((d) => d.exercises).find((e) => e.id === exId)?.name || fallback || exId;
  const entries: Entry[] = ws.entries
    .map((e) => ({
      exId: e.exId, name: nameOf(e.exId, e.name),
      sets: e.sets.map((s): SetLog => (isNum(s.rir) ? { weight: s.weight, reps: s.reps, rir: s.rir } : { weight: s.weight, reps: s.reps })),
    }))
    .filter((e) => e.sets.length);
  const session: Session = {
    id: ws.id, dayId: ws.dayId, dayName: day?.name || ws.dayName || '', date: ws.start, end: ws.end, notes: '', entries,
    source: 'watch',
  };
  if (deloadNow(c)) session.deload = true;
  session.prs = sessionPRs(c, entries);
  if (ws.hr && (isNum(ws.hr.avg) || isNum(ws.hr.max))) session.hr = { avg: ws.hr.avg, max: ws.hr.max };
  return session;
}

/* ---------------- Lignes de la base ---------------- */

/** Ligne de la table `sessions`. */
export interface SessionRow {
  user_id: string; id: string; day_id: string | null; day_name: string; started_at: string; ended_at: string | null;
  notes: string; entries: Session['entries']; prs: Session['prs']; updated_at: string;
  deload?: boolean | null; source?: 'app' | 'watch'; hr?: Session['hr'] | null;
}

export const sessionToRow = (s: Session, userId: string): SessionRow => ({
  user_id: userId,
  id: s.id,
  day_id: s.dayId ?? null,
  day_name: s.dayName || '',
  started_at: new Date(s.date).toISOString(),
  ended_at: s.end ? new Date(s.end).toISOString() : null,
  notes: s.notes || '',
  entries: s.entries || [],
  prs: s.prs || [],
  updated_at: new Date().toISOString(),
  // Colonnes ajoutées pour la montre : envoyées seulement si utiles (compatibles avec une base pas encore migrée)
  ...(s.source === 'watch' ? { source: 'watch' as const } : {}),
  ...(s.hr ? { hr: s.hr } : {}),
  ...(s.deload ? { deload: true } : {}),
});

export const sessionFromRow = (r: SessionRow): Session => ({
  id: r.id,
  dayId: r.day_id,
  dayName: r.day_name,
  date: Date.parse(r.started_at),
  end: r.ended_at ? Date.parse(r.ended_at) : Date.parse(r.started_at),
  notes: r.notes || '',
  entries: r.entries || [],
  prs: r.prs || [],
  ...(r.source === 'watch' ? { source: 'watch' as const } : {}),
  ...(r.hr ? { hr: r.hr } : {}),
  ...(r.deload ? { deload: true } : {}),
});

/** Contexte côté serveur, depuis les lignes `profiles` et `sessions`. */
export function serverCtx(profile: { program: Program; settings: Partial<Settings> }, rows: SessionRow[], now: number): Ctx {
  return {
    program: profile.program,
    settings: { ...DEFAULT_SETTINGS, ...(profile.settings || {}) },
    sessions: rows.map(sessionFromRow).sort((a, b) => a.date - b.date),
    now,
  };
}
