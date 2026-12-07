/* ============================================================
   État de l'app : chargement, sauvegarde, migration, abonnement.
   Modèle volontairement simple : un objet `state` (données persistées)
   et un objet `ui` (état d'écran). Les actions les modifient puis
   appellent commit() (sauvegarde + rafraîchissement) ou refresh().
   Le format des données est identique à la version précédente :
   mêmes clés localStorage, même JSON côté Supabase.
   ============================================================ */
import { useSyncExternalStore } from 'react';
import { completeMuscles, inferBodyweight, inferExercise, migrateMuscles } from '../engine/science';
import { currentNote } from '../engine/generator';
import { uid } from '../engine/util';
import type { AppState, Exercise, Program, Settings, GenParams, MuscleId } from '../engine/types';
import type { Note } from '../engine/types';

export const STORAGE_KEY = 'muscu.v1';

export const DEFAULT_SETTINGS: Settings = {
  engine: 'science',
  goal: 'hypertrophy',
  daysPerWeek: 3,
  logRir: true,
  barWeight: 20,
  plates: [25, 20, 15, 10, 5, 2.5, 1.25],
  rest: 120, // repos par défaut (mode classique)
  deloadAfter: 2,
  deloadPct: 10,
  sound: true,
  deload: null,
  cycle: null,
  lastDeloadAt: 0,
  deloadSnooze: 0,
  goals: [],
  bodyWeight: null,
  volumeTarget: 'optimal',
  failureMode: 'off',
  autoCalib: true,
  rirBiasResetAt: 0,
  coachLog: [],
};

export function newExercise(name: string, sets: number, repMin: number, repMax: number, increment: number, startWeight: number, extra: Partial<Exercise> = {}): Exercise {
  const inf = inferExercise(name);
  const bwf = inferBodyweight(name);
  return { id: uid(), name, sets, repMin, repMax, increment, startWeight, rest: null, rir: null, note: '',
    muscles: inf?.muscles || [], type: inf?.type || 'compound', autoMuscles: true, superset: false,
    bw: bwf > 0, bwFactor: bwf || 1, ...extra };
}

export function defaultProgram(): Program {
  const ex = newExercise;
  return {
    id: uid(), name: 'Programme de départ', library: [],
    days: [
      { id: uid(), name: 'Séance A', exercises: [
        ex('Squat', 3, 5, 8, 2.5, 40),
        ex('Développé couché', 3, 6, 10, 2.5, 30),
        ex('Rowing barre', 3, 8, 12, 2.5, 30),
        ex('Curl biceps', 3, 10, 15, 1, 10, { superset: true }),
        ex('Extension triceps', 3, 10, 15, 1, 10),
      ] },
      { id: uid(), name: 'Séance B', exercises: [
        ex('Soulevé de terre roumain', 3, 6, 10, 2.5, 40),
        ex('Développé militaire', 3, 6, 10, 2.5, 20),
        ex('Tractions', 3, 5, 10, 0, 0),
        ex('Élévations latérales', 3, 12, 20, 1, 6, { superset: true }),
        ex('Leg curl', 3, 10, 15, 2.5, 20),
      ] },
    ],
  };
}

/** Complète les données créées par une ancienne version (muscles, type, superset…). */
export function migrateProgram(program: Program, isLibrary = false): Program {
  program.id = program.id || uid();
  program.name = program.name || 'Mon programme';
  if (!isLibrary) {
    program.library = Array.isArray(program.library) ? program.library : [];
    program.library.forEach((p) => { delete p.library; migrateProgram(p, true); });
  }
  program.days = Array.isArray(program.days) ? program.days : [];
  // Priorités d'un programme généré avec l'ancienne liste de muscles
  if (program.meta && Array.isArray(program.meta.priorities)) {
    const map: Record<string, MuscleId[]> = { back: ['lats', 'upperback'], shoulders: ['sidedelts'] };
    program.meta.priorities = [...new Set((program.meta.priorities as string[]).flatMap((m) => map[m] || [m as MuscleId]))].slice(0, 3);
  }
  for (const d of program.days) {
    d.exercises = Array.isArray(d.exercises) ? d.exercises : [];
    for (const ex of d.exercises) {
      // Version à 10 muscles : « Dos » et « Épaules » deviennent dorsaux / haut du dos et avant / côté / arrière d'épaule
      if (Array.isArray(ex.muscles)) ex.muscles = migrateMuscles(ex.muscles as string[], ex.name);
      if (Array.isArray(ex.muscles) && (program.musclesRev || 0) < 2) ex.muscles = completeMuscles(ex.muscles, ex.name);
      if (!Array.isArray(ex.muscles)) {
        const inf = inferExercise(ex.name);
        ex.muscles = inf?.muscles || [];
        ex.type = ex.type || inf?.type || 'compound';
        ex.autoMuscles = true;
      }
      ex.type = ex.type || 'compound';
      ex.superset = !!ex.superset;
      if (ex.rir === undefined) ex.rir = null;
      if (ex.rest === undefined) ex.rest = null;
      if (ex.note === undefined) ex.note = '';
      ex.note = currentNote(ex.name, ex.note);
      if (ex.bw === undefined) { const f = inferBodyweight(ex.name); ex.bw = f > 0; ex.bwFactor = f || 1; }
    }
  }
  program.musclesRev = 2;
  return program;
}

export function migrate(s: AppState): AppState {
  s.settings = { ...DEFAULT_SETTINGS, ...(s.settings || {}) };
  s.sessions = Array.isArray(s.sessions) ? s.sessions : [];
  migrateProgram(s.program);
  s.active = s.active || null;
  return s;
}

export function freshState(): AppState {
  return { program: defaultProgram(), sessions: [], active: null, settings: { ...DEFAULT_SETTINGS } };
}

function load(): AppState {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (s && s.program) return migrate(s);
  } catch { /* données illisibles : on repart à zéro */ }
  return freshState();
}

/** Données de l'utilisateur (persistées). Lecture partout ; modifications via les actions. */
export let state: AppState = load();
/** Remplace tout l'état (import, déconnexion, réinitialisation). */
export function replaceState(next: AppState): void { state = next; }

/* ----- État d'écran (non persisté) ----- */

export type View = 'today' | 'program' | 'programs' | 'generate' | 'quick' | 'progress' | 'history' | 'stats' | 'more' | 'summary' | 'science';

export interface UIState {
  view: View;
  histTab: 'overview' | 'sessions' | 'exercises';
  exName: string | null;
  summaryId: string | null;
  calcWeight: string;
  authMode: 'login' | 'signup' | 'reset';
  authBusy: boolean;
  recovery: boolean;
  why: Set<string>;
  openEx: Set<string>;
  /** Séance en mode « changer l'ordre » (index), ou null. */
  reorder: number | null;
  budget: number | null;
  goalForm: boolean;
  gen: { p: GenParams; result: { program: Program; notes: Note[] } | null } | null;
  genSwap: { di: number; xi: number } | null;
  swapEntry: number | null;
  swapReason: 'busy' | 'pain' | 'other';
  toast: string | null;
  /** Séance en cours : exercice affiché en grand (null = automatique). */
  focusEi: number | null;
  /** Présentation de l'app : étape affichée (null = fermée). */
  tour: number | null;
  /** Sections repliables ouvertes (Profil, analyses…). */
  sections: Set<string>;
  /** Exercices dont les réglages avancés sont affichés. */
  exAdv: Set<string>;
  /** Saisie rapide d'un programme : une zone de texte par séance. */
  quick: { days: { name: string; text: string }[] } | null;
}

export const ui: UIState = {
  view: 'today', histTab: 'overview', exName: null, summaryId: null, calcWeight: '',
  authMode: 'login', authBusy: false, recovery: false, why: new Set(), openEx: new Set(), reorder: null,
  budget: null, goalForm: false, gen: null, genSwap: null, swapEntry: null, swapReason: 'busy', toast: null, focusEi: null,
  tour: null, sections: new Set(), exAdv: new Set(), quick: null,
};

/* ----- Abonnement (React) ----- */

let version = 0;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Redessine l'interface. */
export function refresh(): void { version++; listeners.forEach((l) => l()); }

let saveFailed = false;
export function save(): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); saveFailed = false; }
  catch { if (!saveFailed) { saveFailed = true; toast('Impossible de sauvegarder sur cet appareil'); } }
}
/** Sauvegarde puis redessine. */
export function commit(): void { save(); refresh(); }

/** Hook React : le composant se redessine à chaque changement d'état. */
export function useStore(): number { return useSyncExternalStore(subscribe, () => version); }

/* ----- Navigation & messages ----- */

export function go(view: View, opts: { scroll?: boolean } = {}): void {
  ui.view = view;
  refresh();
  if (opts.scroll !== false) window.scrollTo(0, 0);
}

let toastT: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string): void {
  ui.toast = msg;
  refresh();
  clearTimeout(toastT);
  toastT = setTimeout(() => { ui.toast = null; refresh(); }, 3200);
}

export const science = (): boolean => state.settings.engine !== 'classic';
export type { MuscleId };
