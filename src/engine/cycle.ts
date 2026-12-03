/*
 * Cycles d'entraînement (périodisation).
 *
 *  - Par blocs : phases successives (volume → force → [pic] → décharge), chacune avec sa fourchette de reps
 *    et un effort qui monte de semaine en semaine (RIR qui baisse).
 *  - Ondulatoire (DUP) : chaque exercice alterne lourd / moyen / léger d'une séance à l'autre ;
 *    l'effort monte sur 4 semaines, puis décharge.
 *
 * Le cycle ne fixe que les paramètres (reps, RIR, séries) : la charge reste calculée par le moteur
 * à partir du 1RM estimé et du RIR noté (autorégulation), et non par un pourcentage figé.
 */
import type { ExType } from './types';

export type CycleMode = 'block' | 'dup';
export interface Cycle { mode: CycleMode; /** Début de la semaine 1 (lundi 0 h). */ start: number }

export type PhaseKey = 'vol' | 'force' | 'peak' | 'deload' | 'heavy' | 'medium' | 'light';
type Range = [number, number];

interface PhaseDef {
  label: string;
  /** Fourchettes [polyarticulaire, isolation] ; null = fourchette du programme. */
  reps: [Range, Range] | null;
  /** RIR [polyarticulaire, isolation] en début et en fin de phase ; null = RIR habituel de l'exercice. */
  rir: { from: [number, number]; to: [number, number] } | null;
  /** Séries en plus / en moins sur l'isolation. */
  isoSets?: number;
  desc: string;
}

export const PHASES: Record<PhaseKey, PhaseDef> = {
  vol: { label: 'Volume', reps: [[8, 12], [12, 20]], rir: { from: [3, 2], to: [1, 0] },
    desc: 'Charges modérées, séries plus longues : la phase qui construit le plus de muscle. L\'effort monte chaque semaine.' },
  force: { label: 'Force', reps: [[4, 6], [8, 12]], rir: { from: [2, 2], to: [1, 1] },
    desc: 'Moins de reps, charges lourdes sur les polyarticulaires : on transforme le muscle construit en force.' },
  peak: { label: 'Pic de force', reps: [[2, 4], [8, 12]], rir: { from: [2, 2], to: [1, 1] }, isoSets: -1,
    desc: 'Charges très lourdes et un peu moins d\'isolation pour exprimer ta force maximale en arrivant frais.' },
  deload: { label: 'Décharge', reps: null, rir: null,
    desc: 'Semaine allégée (moitié des séries, −10 %) pour évacuer la fatigue du cycle. Le suivant repart avec des charges recalculées.' },
  heavy: { label: 'Lourd', reps: [[4, 6], [6, 10]], rir: { from: [2, 2], to: [2, 2] }, desc: 'Peu de reps, charge lourde.' },
  medium: { label: 'Moyen', reps: null, rir: null, desc: 'La fourchette de ton programme.' },
  light: { label: 'Léger', reps: [[12, 15], [15, 20]], rir: { from: [2, 1], to: [2, 1] }, desc: 'Beaucoup de reps, charge légère.' },
};

/** Ordre de rotation des intensités en ondulatoire (par exercice). */
export const DUP_ORDER: PhaseKey[] = ['heavy', 'medium', 'light'];
/** Ajustement du RIR semaine après semaine en ondulatoire (l'effort monte), puis décharge. */
const DUP_WEEK_RIR = [1, 0, 0, -1];

export interface WeekDef { phase: PhaseKey | 'dup'; /** Rang de la semaine dans sa phase. */ i: number; len: number }

function expand(parts: [PhaseKey | 'dup', number][]): WeekDef[] {
  return parts.flatMap(([phase, len]) => Array.from({ length: len }, (_, i) => ({ phase, i, len })));
}

/** Semaines d'un cycle selon le mode et l'objectif. */
export function cycleWeeks(mode: CycleMode, goal: 'hypertrophy' | 'strength'): WeekDef[] {
  if (mode === 'dup') return expand([['dup', 4], ['deload', 1]]);
  return goal === 'strength'
    ? expand([['vol', 3], ['force', 3], ['peak', 2], ['deload', 1]])
    : expand([['vol', 4], ['force', 3], ['deload', 1]]);
}

const WEEK = 7 * 864e5;

export interface CyclePos {
  /** Semaine courante (0 = première). */
  week: number;
  total: number;
  /** Numéro du cycle (1 = premier). */
  n: number;
  def: WeekDef;
  weeks: WeekDef[];
  cycleStart: number;
  phaseStart: number;
}

/** Position dans le cycle à la date `now` ; les cycles s'enchaînent automatiquement. */
export function cyclePosition(c: Cycle, goal: 'hypertrophy' | 'strength', now: number, startOfWeek: (t: number) => number): CyclePos {
  const weeks = cycleWeeks(c.mode, goal);
  const total = weeks.length;
  const idx = Math.max(0, Math.round((startOfWeek(now) - c.start) / WEEK)); // arrondi : changements d'heure
  const week = idx % total;
  const cycleStart = c.start + (idx - week) * WEEK;
  const def = weeks[week];
  return { week, total, n: Math.floor(idx / total) + 1, def, weeks, cycleStart, phaseStart: cycleStart + (week - def.i) * WEEK };
}

export interface ExPlan {
  key: PhaseKey;
  label: string;
  repMin: number;
  repMax: number;
  /** null = RIR habituel de l'exercice. */
  rir: number | null;
  sets: number;
  deload: boolean;
}

const lerp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);

/**
 * Paramètres d'un exercice pour la semaine courante.
 * @param dupIndex  en ondulatoire : nombre de fois où l'exercice a déjà été fait dans ce cycle
 * @param baseRir   RIR habituel de l'exercice (sert en ondulatoire)
 */
export function exercisePlan(pos: CyclePos, ex: { type: ExType; repMin: number; repMax: number; sets: number }, baseRir: number, dupIndex = 0): ExPlan {
  const iso = ex.type === 'isolation' ? 1 : 0;
  const { def } = pos;
  const key: PhaseKey = def.phase === 'dup' ? DUP_ORDER[dupIndex % DUP_ORDER.length] : def.phase;
  const P = PHASES[key];
  const base = { key, label: P.label, repMin: ex.repMin, repMax: ex.repMax, rir: null as number | null, sets: ex.sets, deload: key === 'deload' };
  if (key === 'deload') return base;
  if (P.reps) { [base.repMin, base.repMax] = P.reps[iso]; }
  const t = def.len > 1 ? def.i / (def.len - 1) : 1;
  let rir = P.rir ? lerp(P.rir.from[iso], P.rir.to[iso], t) : baseRir;
  if (def.phase === 'dup') rir += DUP_WEEK_RIR[def.i] ?? 0;
  // Jamais l'échec planifié sur les polyarticulaires : fatigue élevée pour aucun gain de force (Robinson 2024)
  base.rir = Math.max(iso ? 0 : 1, rir);
  if (iso && P.isoSets) base.sets = Math.max(2, ex.sets + P.isoSets);
  return base;
}

/** Part du 1RM correspondant à `reps` reps à `rir` reps de l'échec (Epley inversé). */
export const pctOf1RM = (reps: number, rir: number, k = 35): number => 1 / (1 + (reps + rir) / k);

/** Fourchette d'intensité « ≈ 75–80 % » pour une fourchette de reps et un RIR. */
export function intensityLabel(repMin: number, repMax: number, rir: number): string {
  const hi = Math.round(pctOf1RM(repMin, rir) * 100);
  const lo = Math.round(pctOf1RM(repMax, rir) * 100);
  return lo === hi ? `≈ ${hi} %` : `≈ ${lo}–${hi} %`;
}

/** Résumé d'une semaine pour l'affichage (polyarticulaires / isolation). */
export function weekSummary(def: WeekDef): { label: string; compound?: string; isolation?: string; desc: string } {
  if (def.phase === 'dup') {
    const off = DUP_WEEK_RIR[def.i] ?? 0;
    return { label: 'Ondulatoire', desc: `Chaque exercice alterne lourd (4–6 reps), moyen (ta fourchette) et léger (12–15 reps).${off > 0 ? ' Semaine de reprise : 1 rep de marge en plus.' : off < 0 ? ' Semaine la plus dure : 1 rep de marge en moins.' : ''}` };
  }
  const P = PHASES[def.phase];
  if (!P.reps || !P.rir) return { label: P.label, desc: P.desc };
  const t = def.len > 1 ? def.i / (def.len - 1) : 1;
  const fmt = (k: 0 | 1) => {
    const [a, b] = P.reps![k];
    const r = Math.max(k ? 0 : 1, lerp(P.rir!.from[k], P.rir!.to[k], t));
    return `${a}–${b} reps · RIR ${r} · ${intensityLabel(a, b, r)}`;
  };
  return { label: P.label, compound: fmt(0), isolation: fmt(1), desc: P.desc };
}
