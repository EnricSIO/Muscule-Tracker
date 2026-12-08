/* Types partagés : données persistées (localStorage + Supabase) et objets du moteur. */
import type { Cycle, PhaseKey } from './cycle';

export type MuscleId = 'chest' | 'lats' | 'upperback' | 'frontdelts' | 'sidedelts' | 'reardelts'
  | 'biceps' | 'triceps' | 'quads' | 'hams' | 'glutes' | 'calves' | 'abs';
/** Anciens identifiants (avant la séparation du dos et des épaules), convertis au chargement. */
export type LegacyMuscleId = 'back' | 'shoulders';
export type ExType = 'compound' | 'isolation';
export type Goal = 'hypertrophy' | 'strength' | 'powerbuilding' | 'general';
export type Equipment = 'gym' | 'db' | 'bw';
export type VolumeTarget = 'efficient' | 'optimal' | 'high';
export type Variation = 'core' | 'same' | 'varied';
export type Level = 'beginner' | 'intermediate' | 'advanced';
export type TargetKind = 'start' | 'up' | 'reps' | 'retry' | 'down' | 'deload' | 'max' | 'reset' | 'phase' | 'manual';

/** Série enregistrée dans l'historique. */
export interface SetLog {
  weight: number;
  reps: number;
  rir?: number;
  /** Série volontairement poussée à l'échec. */
  fail?: boolean;
  /** Calibration : RIR estimé en arrivant à `at` reps. */
  est?: number;
  at?: number;
}

export interface Entry {
  exId: string; name: string; sets: SetLog[];
  /** Cycle : phase ou intensité de cette séance (volume, force, lourd…). */
  ph?: PhaseKey;
  /** Cycle : RIR visé ce jour-là. */
  q?: number;
}

export interface PR { name: string; value: number; before: number }

export interface Session {
  id: string;
  dayId: string | null;
  dayName: string;
  date: number;
  end: number;
  notes: string;
  entries: Entry[];
  prs?: PR[];
  deload?: boolean;
  /** Où la séance a été faite (absent = app). */
  source?: 'app' | 'watch';
  /** Fréquence cardiaque (montre). */
  hr?: { avg?: number; max?: number };
}

export interface Exercise {
  id: string;
  name: string;
  sets: number;
  repMin: number;
  repMax: number;
  increment: number;
  startWeight: number;
  rest: number | null;
  rir: number | null;
  note: string;
  muscles: MuscleId[];
  type: ExType;
  autoMuscles?: boolean;
  superset: boolean;
  bw?: boolean;
  bwFactor?: number;
  /** Emplacement du générateur (pour proposer des alternatives). */
  slot?: string;
  // Coach automatique
  autoAt?: number;
  autoStage?: number;
  baseRange?: [number, number];
  rangeChangedAt?: number;
  /** Nombre de séries changé à la main : les séances d'avant sont jugées sur l'ancien nombre. */
  setsChange?: { at: number; before: number };
  autoFrom?: string;
  pain?: number[];
  /** Charge réglée à la main pour la prochaine séance (ignorée dès qu'une séance plus récente existe). */
  setWeight?: { w: number; at: number };
}

export interface Day { id: string; name: string; exercises: Exercise[] }

export interface GenParams {
  goal: Goal;
  days: number;
  duration: number;
  level: Level;
  equipment: Equipment;
  volume: VolumeTarget;
  variation?: Variation;
  priorities: MuscleId[];
  trend: boolean;
  seed?: number;
}

export interface Program {
  id: string;
  name: string;
  days: Day[];
  meta?: GenParams & { generated?: boolean; createdAt?: number };
  library?: Program[];
  /** 2 : les listes de muscles ont été complétées (fin de la limite à 2 muscles par exercice). */
  musclesRev?: number;
}

export interface CoachEntry {
  id: string;
  t: number;
  seen: boolean;
  kind: 'range' | 'swap' | 'pain';
  text: string;
  why: string;
  refs: string[];
  day?: string;
  newId?: string;
  prev?: Exercise;
  weeks?: number;
  undone?: boolean;
}

/** Objectif de 1RM estimé. `added` : la cible est le lest (exercice au poids du corps), sinon la charge totale. */
export interface Goal1RM { id: string; name: string; target: number; added?: boolean }

export interface Settings {
  engine: 'science' | 'classic';
  goal: 'hypertrophy' | 'strength';
  daysPerWeek: number;
  logRir: boolean;
  barWeight: number;
  plates: number[];
  rest: number;
  deloadAfter: number;
  deloadPct: number;
  sound: boolean;
  deload: { left: number } | null;
  lastDeloadAt: number;
  deloadSnooze: number;
  goals: Goal1RM[];
  bodyWeight: number | null;
  volumeTarget: VolumeTarget;
  failureMode: 'off' | 'isolation' | 'all';
  autoCalib: boolean;
  rirBiasResetAt: number;
  coachLog: CoachEntry[];
  /** Périodisation : null = aucune (progression continue). */
  cycle: Cycle | null;
  /** Séances de la montre déjà prises en compte (décharge, plateaux). */
  watchApplied?: string[];
}

/** Recommandation pour la prochaine séance d'un exercice. */
export interface Target {
  weight: number;
  reps: number[];
  rir?: number;
  kind: TargetKind;
  msg: string;
  why: string;
  refs: string[];
  plateau?: number;
}

export interface HistItem { session: { date: number } & Partial<Session>; entry: { sets: SetLog[] } & Partial<Entry> }

export interface Note { text: string; refs: string[]; kind?: string; level?: 'good' | 'warn' | 'info' }

export interface Trend { trend: 'up' | 'flat' | 'down'; plateauWeeks: number }

/* ----- Séance en cours (non synchronisée) ----- */

export interface ActiveSet {
  weight: number;
  reps: number;
  target: number;
  rir: number | null;
  done: boolean;
  fail?: boolean;
  est?: number | null;
  at?: number;
}

export interface ActiveEntry {
  exId: string;
  exDef?: Exercise;
  name: string;
  note: string;
  label: string;
  group: string | null;
  rest: number;
  target: Target;
  showWarmup: boolean;
  showWhy: boolean;
  suggest: { weight: number; msg: string } | null;
  calib?: boolean;
  swappedFrom?: string;
  /** Cycle : paramètres du jour pour cet exercice. */
  ph?: PhaseKey;
  plan?: { repMin: number; repMax: number; rir: number | null; sets: number };
  sets: ActiveSet[];
}

export interface Active {
  id: string;
  dayId: string;
  dayName: string;
  start: number;
  notes: string;
  deload: boolean;
  budget: { minutes: number; removed: number } | null;
  entries: ActiveEntry[];
}

export interface SyncMeta {
  pending: string[];
  deleted: string[];
  profileDirty: boolean;
  profileRev: number;
  profileUpdatedAt: number;
  lastSync: number;
  userId: string | null;
}

export interface AppState {
  program: Program;
  sessions: Session[];
  active: Active | null;
  settings: Settings;
  sync?: SyncMeta;
}
