/* ============================================================
   Logique de l'app : progression, séance en cours, coach automatique,
   programmes, objectifs, import/export.
   Chaque action modifie `state` / `ui` puis appelle commit() ou refresh().
   ============================================================ */
import {
  computeRirBias, deloadAdvice, estimateMinutes, exerciseTrend, exerciseType, fitToTime, inferBodyweight, inferExercise,
  liveAdjust, restAfter, sci, scienceTarget, setRirBias, smoothedE1, targetRir, withOffset, EPLEY_K, repsK,
} from '../engine/science';
import { alternativesFor, findDef, generateProgram, swapExercise, trendNote, type ExDef } from '../engine/generator';
import { isNum, uid } from '../engine/util';
import { defaultIncrement, parseQuickText } from '../engine/quick';
import { DUP_ORDER, cyclePosition, exercisePlan, intensityLabel, type CycleMode, type CyclePos, type ExPlan } from '../engine/cycle';
import type {
  Active, ActiveEntry, ActiveSet, CoachEntry, Day, Entry, Exercise, GenParams, HistItem, MuscleId, Program, Session, SetLog, Target,
} from '../engine/types';
import * as Sync from '../sync/sync';
import { commit, go, migrate, newExercise, refresh, save, science, state, toast, ui, replaceState, freshState, STORAGE_KEY } from './store';
import { DAY, WEEK, fmt, norm, num, startOfWeek } from './format';
import { startTimer, stopTimer } from './timer';

/** Le programme ou les réglages ont changé : sauvegarde + synchro. */
export function programChanged(): void { save(); Sync.profileChanged(); }

/* ---------------- Recherches ---------------- */

export function findEx(exId: string | undefined): Exercise | null {
  for (const d of state.program.days) for (const e of d.exercises) if (e.id === exId) return e;
  return null;
}
export function findExByName(name: string): Exercise | null {
  for (const d of state.program.days) for (const e of d.exercises) if (norm(e.name) === norm(name)) return e;
  return null;
}
/** Exercice d'une entrée de séance : celui du programme, ou celui choisi en remplacement pendant la séance. */
export function exOfEntry(e: Pick<ActiveEntry, 'exId' | 'name'> & { exDef?: Exercise }): Exercise | null {
  return findEx(e.exId) || e.exDef || findExByName(e.name);
}
/** Exercice d'une entrée de séance, avec les paramètres du cycle (fourchette, RIR) de ce jour-là. */
export function entryEx(e: Pick<ActiveEntry, 'exId' | 'name' | 'plan'> & { exDef?: Exercise }): Exercise | null {
  const ex = exOfEntry(e);
  return ex && e.plan ? { ...ex, ...e.plan, rir: e.plan.rir ?? ex.rir, rangeChangedAt: undefined } : ex;
}
export function findDay(dayId: string | null): Day | null { return state.program.days.find((d) => d.id === dayId) || null; }

/**
 * Entrées passées d'un exercice (plus récente d'abord).
 * Si l'exercice n'a jamais été fait sous cet identifiant (nouveau programme),
 * on reprend l'historique d'un exercice du même nom : la progression continue.
 */
export function exHistory(ref: Exercise | string, { includeDeload = true } = {}): (HistItem & { session: Session; entry: Entry })[] {
  const id = typeof ref === 'string' ? ref : ref.id;
  const ex = typeof ref === 'string' ? findEx(ref) : ref;
  const collect = (match: (x: Entry) => boolean) => {
    const out: (HistItem & { session: Session; entry: Entry })[] = [];
    for (let i = state.sessions.length - 1; i >= 0; i--) {
      const s = state.sessions[i];
      if (!includeDeload && s.deload) continue;
      const e = s.entries.find(match);
      if (e && e.sets.length) out.push({ session: s, entry: e });
    }
    return out;
  };
  let out = collect((x) => x.exId === id);
  if (!out.length && ex && ex.name) out = collect((x) => norm(x.name) === norm(ex.name));
  return out;
}

export const topWeight = (entry: { sets: SetLog[] }): number => Math.max(...entry.sets.map((s) => s.weight));
export const e1rm = (w: number, r: number, k = EPLEY_K): number => (w > 0 && r > 0 ? w * (1 + r / k) : 0);
/** Part du poids du corps à ajouter à la charge (exercices lestés). */
export function bwOffset(ex: Partial<Exercise> | null | undefined): number {
  const bw = state.settings.bodyWeight;
  return ex && ex.bw && bw && bw > 0 ? bw * (ex.bwFactor || 1) : 0;
}
export const entryOffset = (entry: Pick<Entry, 'exId' | 'name'>): number => bwOffset(findEx(entry.exId) || findExByName(entry.name));
/** Part du poids du corps d'un exercice, retrouvé par son nom. */
export const nameOffset = (name: string): number => bwOffset(findExByName(name));
/**
 * Charge ou 1RM à afficher. Les calculs comptent le poids du corps des exercices lestés,
 * mais on affiche le lest : « PDC + 50 kg » plutôt que 131 kg.
 */
export function loadLabel(total: number, off: number, digits = 1): string {
  const r = (x: number) => fmt(Math.round(x * 10 ** digits) / 10 ** digits);
  if (!(off > 0)) return `${r(total)} kg`;
  const add = total - off;
  if (Math.abs(add) < 0.5) return 'PDC';
  return add > 0 ? `PDC + ${r(add)} kg` : `PDC − ${r(-add)} kg`;
}
/** Meilleur 1RM estimé d'une séance (Epley, poids du corps compris pour les exercices lestés). */
export const entryBest = (entry: Pick<Entry, 'exId' | 'name' | 'sets'>): number => {
  const off = entryOffset(entry);
  const k = repsK(findEx(entry.exId) || findExByName(entry.name) || { name: entry.name });
  return Math.max(0, ...entry.sets.map((s) => e1rm(s.weight + off, s.reps, k)));
};
export const volume = (entries: { sets: SetLog[] }[]): number => entries.reduce((a, e) => a + e.sets.reduce((b, s) => b + s.weight * s.reps, 0), 0);

export function roundTo(x: number, step: number): number {
  const st = step > 0 ? step : 2.5;
  return Math.round(x / st) * st;
}
export const restFallback = (): number | undefined => (science() ? undefined : state.settings.rest);
export function restFor(ex: Partial<Exercise> | null): number {
  if (!ex) return state.settings.rest;
  return restAfter(ex, restFallback());
}

/** Facteur de calibration : durée réelle / durée estimée sur les dernières séances de ce jour. */
export function durationFactor(day: Day): number {
  const ratios: number[] = [];
  for (let i = state.sessions.length - 1; i >= 0 && ratios.length < 5; i--) {
    const s = state.sessions[i];
    if (s.dayId !== day.id || s.deload || !s.end) continue;
    const est = estimateMinutes(day.exercises, restFallback(), (ex) => s.entries.find((e) => e.exId === ex.id)?.sets.length || 0);
    const real = (s.end - s.date) / 60000;
    if (est >= 10 && real >= 10 && real < 240) ratios.push(real / est);
  }
  if (ratios.length < 2) return 1;
  ratios.sort((a, b) => a - b);
  return Math.min(1.5, Math.max(0.7, ratios[Math.floor(ratios.length / 2)]));
}
export function dayMinutes(day: Day): number {
  return Math.round(estimateMinutes(day.exercises, restFallback()) * durationFactor(day));
}

/* ---------------- Progression ---------------- */

/** Mode classique : double progression avec incrément fixe et deload après N échecs. */
function classicTarget(ex: Exercise, h: HistItem[]): Target {
  const n = Math.max(1, ex.sets | 0);
  const fill = (r: number) => Array<number>(n).fill(r);
  const refs = ['helms2016'];
  if (!h.length) {
    return { weight: ex.startWeight || 0, reps: fill(ex.repMin), kind: 'start', refs,
      msg: `Première fois : vise ${ex.repMin}–${ex.repMax} reps propres et ajuste la charge.`,
      why: 'Sans historique, on part de la charge de départ du programme.' };
  }
  const last = h[0].entry;
  const w = topWeight(last);
  const work = last.sets.filter((s) => s.weight === w);
  const failedAt = (entry: { sets: SetLog[] }) => {
    const tw = topWeight(entry);
    const ws = entry.sets.filter((s) => s.weight === tw);
    return ws.length < n || ws.some((s) => s.reps < ex.repMin);
  };
  const why = `Double progression : +1 rep par série jusqu'à ${ex.repMax}, puis +${fmt(ex.increment)} kg et retour à ${ex.repMin} reps.`;

  if (work.length >= n && work.every((s) => s.reps >= ex.repMax)) {
    if (!(ex.increment > 0)) {
      return { weight: w, reps: fill(ex.repMax), kind: 'max', why, refs,
        msg: 'Haut de fourchette atteint Ajoute du lest ou monte la fourchette de reps.' };
    }
    return { weight: w + ex.increment, reps: fill(ex.repMin), kind: 'up', why, refs,
      msg: `${ex.repMax} reps sur toutes les séries → +${fmt(ex.increment)} kg` };
  }
  if (failedAt(last)) {
    let fails = 0;
    for (const { entry } of h) {
      if (topWeight(entry) !== w || !failedAt(entry)) break;
      fails++;
    }
    const after = state.settings.deloadAfter;
    if (after > 0 && fails >= after && w > 0) {
      const pct = state.settings.deloadPct;
      const nw = Math.max(0, roundTo(w * (1 - pct / 100), ex.increment));
      return { weight: nw, reps: fill(ex.repMin), kind: 'deload', why, refs,
        msg: `${fails} séances sous ${ex.repMin} reps → deload −${pct} %, on repart plus fort.` };
    }
    return { weight: w, why, refs,
      reps: Array.from({ length: n }, (_, i) => Math.min(ex.repMax, Math.max(ex.repMin, work[i]?.reps ?? ex.repMin))),
      kind: 'retry', msg: `Pas encore ${ex.repMin} reps partout → même charge, on retente.` };
  }
  return { weight: w, why, refs,
    reps: Array.from({ length: n }, (_, i) => Math.min(ex.repMax, (work[i]?.reps ?? ex.repMin) + 1)),
    kind: 'reps', msg: 'Même charge, +1 rep par série.' };
}

/* ---------------- Cycles (périodisation) ---------------- */

/** Position dans le cycle en cours (null : pas de périodisation, ou mode classique). */
export function cyclePos(now = Date.now()): CyclePos | null {
  const c = state.settings.cycle;
  if (!c || !science()) return null;
  return cyclePosition(c, state.settings.goal, now, startOfWeek);
}
export const cycleDeloadWeek = (): boolean => cyclePos()?.def.phase === 'deload';

/** Paramètres de la semaine pour un exercice (null sans cycle). */
export function planFor(ex: Exercise): ExPlan | null {
  const pos = cyclePos();
  if (!pos) return null;
  // Ondulatoire : l'intensité tourne à chaque fois que l'exercice est fait dans le cycle
  const k = pos.def.phase === 'dup'
    ? exHistory(ex, { includeDeload: false }).filter((h) => h.session.date >= pos.cycleStart && h.entry.ph && DUP_ORDER.includes(h.entry.ph)).length : 0;
  return exercisePlan(pos, { type: exerciseType(ex), repMin: ex.repMin, repMax: ex.repMax, sets: ex.sets }, targetRir(ex, state.settings), k);
}

/** Choisit le mode de cycle (null = aucun) ; un nouveau cycle commence cette semaine. */
export function setCycle(mode: CycleMode | null): void {
  state.settings.cycle = mode ? { mode, start: startOfWeek(Date.now()) } : null;
  programChanged(); refresh();
}

export function computeTarget(ex0: Exercise, plan: ExPlan | null = planFor(ex0)): Target {
  const cyc = plan && !plan.deload ? plan : null;
  const ex: Exercise = cyc ? { ...ex0, repMin: cyc.repMin, repMax: cyc.repMax, rir: cyc.rir ?? ex0.rir, sets: cyc.sets, rangeChangedAt: undefined } : ex0;
  const all = exHistory(ex0, { includeDeload: false });
  // Avec un cycle, la progression se fait entre séances de la même phase (ou de la même intensité en ondulatoire)
  let h = all;
  if (cyc) {
    const pos = cyclePos()!;
    const since = pos.def.phase === 'dup' ? Date.now() - 6 * WEEK : pos.phaseStart;
    h = all.filter((x) => x.entry.ph === cyc.key && x.session.date >= since);
  }
  const off = bwOffset(ex);
  let t = science() ? scienceTarget(ex, h, state.settings, off) : classicTarget(ex, h);
  if (cyc && !h.length && all.length) t = phaseStart(ex, all, cyc, off);
  if (t.kind === 'start' && ex.autoFrom) {
    t = { ...t, msg: `Nouvelle variante (remplace ${ex.autoFrom}) : charge de départ estimée prudemment, ajuste si besoin.`,
      why: `L'app a remplacé ${ex.autoFrom} après un plateau. La charge de départ correspond à ~80 % de ton niveau sur l'ancien exercice ; le RIR que tu noteras la recalibrera dès la séance suivante.` };
  }
  if (science() && h.length >= 4) {
    const tr = exerciseTrend(withOffset(h, off), targetRir(ex, state.settings));
    if (tr && tr.plateauWeeks) {
      t = { ...t, plateau: tr.plateauWeeks,
        why: `${t.why} Pas de record depuis ${tr.plateauWeeks} semaines : si ça continue, change de variante ou de fourchette de reps pour relancer la progression.` };
    }
  }
  // Reprise après une pause sur cet exercice : la force se maintient ~4 semaines, puis baisse progressivement
  if (all.length && t.weight + off > 0 && t.kind !== 'start') {
    const gapDays = (Date.now() - all[0].session.date) / DAY;
    // La force maximale tient ~4 semaines (Bosquet 2013) et revient vite à la reprise (Halonen 2024)
    const f = gapDays >= 56 ? 0.85 : gapDays >= 28 ? 0.92 : 1;
    if (f < 1) {
      const w = Math.max(0, roundTo((t.weight + off) * f - off, ex.increment || 2.5));
      const weeks = Math.floor(gapDays / 7);
      t = { ...t, weight: w, reps: Array(t.reps.length).fill(ex.repMin), kind: 'down',
        msg: `Reprise après ${weeks} semaine${weeks > 1 ? 's' : ''} sans cet exercice : −${Math.round((1 - f) * 100)} % pour repartir en douceur.`,
        why: 'Jusqu\'à environ 4 semaines d\'arrêt, la force maximale se maintient ; au-delà, elle baisse progressivement. On reprend un peu plus léger, et le RIR que tu noteras recalibre la charge dès la séance suivante : après une pause, on retrouve son niveau en quelques semaines.',
        refs: ['bosquet2013', 'halonen2024'] };
    }
  }
  const dl = state.settings.deload;
  if ((dl && dl.left > 0) || plan?.deload) {
    const n = Math.max(1, Math.ceil(t.reps.length / 2));
    // On garde la charge : c'est le volume et l'effort qui baissent (Bickel 2011, Bell 2023)
    const w = t.weight;
    const rir = (isNum(t.rir) ? t.rir : 2) + 2;
    t = { ...t, weight: w, reps: t.reps.slice(0, n), rir, kind: 'deload',
      msg: `${plan?.deload && !(dl && dl.left > 0) ? 'Semaine de décharge du cycle' : 'Décharge'} : ${n} série${n > 1 ? 's' : ''}, même charge, garde ~${rir} reps en réserve.`,
      why: 'Diviser les séries par deux et s\'arrêter plus loin de l\'échec dissipe la fatigue accumulée. On garde la charge : réduire le volume en conservant l\'intensité suffit à garder ses acquis, alors qu\'arrêter complètement fait perdre un peu de force. La progression reprend ensuite là où elle s\'était arrêtée ; les séances de décharge ne sont pas prises en compte dans les calculs.',
      refs: ['bell2023', 'bickel2011', 'coleman2024'] };
  }
  return t;
}

/** Début de phase : charge recalculée depuis le 1RM estimé pour la nouvelle fourchette et le nouveau RIR. */
function phaseStart(ex: Exercise, all: HistItem[], plan: ExPlan, off: number): Target {
  const q = targetRir(ex, state.settings);
  const n = Math.max(1, ex.sets | 0);
  const lastW = Math.max(0, ...all[0].entry.sets.map((x) => x.weight));
  const base = { rir: q, reps: Array(n).fill(ex.repMin), kind: 'phase' as const, refs: ['zourdos2016', 'helms2018', 'moesgaard2022'] };
  const K = repsK(ex);
  const e1 = smoothedE1(withOffset(all, off), q, K);
  if (!(ex.increment > 0) || !(e1 > 0) || !(lastW + off > 0)) {
    return { ...base, weight: lastW,
      msg: `${plan.label} : ${ex.repMin}–${ex.repMax} reps, garde ~${q} rep${q > 1 ? 's' : ''} en réserve.`,
      why: `Nouvelle phase du cycle : on change de fourchette de reps. Ajuste la difficulté pour finir à ~${q} reps de l'échec ; le RIR que tu noteras guidera la suite.` };
  }
  const w = Math.max(0, roundTo(sci.loadFor(e1, ex.repMin, q, K) - off, ex.increment));
  const pct = intensityLabel(ex.repMin, ex.repMin, q);
  return { ...base, weight: w,
    msg: `${plan.label} : ${ex.repMin}–${ex.repMax} reps à ~${q} RIR → ${fmt(w)} kg${off ? ' de lest' : ''} (${pct} de ton 1RM).`,
    why: `Nouvelle phase du cycle. La charge est calculée depuis ton 1RM estimé (${loadLabel(e1, off, 0)}) pour ${ex.repMin} reps à ~${q} reps de l'échec, soit ${pct} du 1RM. Ce n'est pas un pourcentage figé : le RIR que tu notes ajuste la charge dès les séries suivantes, ce qui suit ta forme du jour mieux qu'un % fixe.` };
}

export const KIND_LABEL: Record<Target['kind'], string> = {
  phase: 'Phase', reset: '↻ Relance', start: 'Nouveau', up: '↑ Charge', reps: '+ reps', retry: 'Consolide', down: '↓ Charge', deload: 'Décharge', max: 'Top',
};

/* ---------------- Échec & calibration du RIR ---------------- */

function calibrationSamples(): (SetLog & { t: number; name: string })[] {
  const from = state.settings.rirBiasResetAt || 0;
  const out: (SetLog & { t: number; name: string })[] = [];
  for (let i = state.sessions.length - 1; i >= 0 && out.length < 12; i--) {
    const s = state.sessions[i];
    if (s.date < from) break;
    for (const e of s.entries) for (const set of e.sets) {
      if (set.fail && isNum(set.est) && isNum(set.at)) out.push({ ...set, t: s.date, name: e.name });
    }
  }
  return out;
}
/** Biais de RIR personnel, appliqué à tous les calculs du moteur. */
export function rirBiasInfo(): { bias: number; raw: number; n: number; last: number } {
  const samples = calibrationSamples();
  return { ...computeRirBias(samples), last: samples[0]?.t || 0 };
}
export function refreshRirBias(): void { setRirBias(science() ? rirBiasInfo().bias : 0); }
function calibrationDue(): boolean {
  const st = state.settings;
  if (!science() || !st.autoCalib || !st.logRir) return false;
  return Date.now() - (rirBiasInfo().last || 0) > 14 * DAY;
}
export function resetCalibration(): void {
  if (!confirm('Repartir de zéro pour la calibration du RIR ?')) return;
  state.settings.rirBiasResetAt = Date.now();
  programChanged(); refresh();
}

/* ---------------- Coach automatique : plateaux ---------------- */

function coachLog(entry: Omit<CoachEntry, 'id' | 't' | 'seen'>): void {
  const log = state.settings.coachLog || [];
  state.settings.coachLog = [{ id: uid(), t: Date.now(), seen: false, ...entry }, ...log].slice(0, 30);
}

/** Nouvelle fourchette de reps pour relancer un exercice qui stagne. */
function rangeForPlateau(ex: Exercise): Pick<CoachEntry, 'kind' | 'text' | 'why' | 'refs'> {
  const [a, b] = [ex.repMin, ex.repMax];
  let r: [number, number];
  if (state.settings.goal === 'strength' && exerciseType(ex) === 'compound') r = b <= 5 ? [5, 8] : [3, 5];
  else if (b <= 10) r = [a + 4, b + 5];
  else r = [Math.max(5, a - 4), Math.max(8, b - 5)];
  ex.baseRange = ex.baseRange || [a, b];
  ex.repMin = r[0]; ex.repMax = r[1];
  ex.rangeChangedAt = Date.now();
  return { kind: 'range', text: `${ex.name} : fourchette ${a}–${b} → ${r[0]}–${r[1]} reps.`,
    why: 'Pas de record depuis plus de 3 semaines. Changer de fourchette apporte un stimulus nouveau ; la charge est recalculée depuis ton 1RM estimé, tu ne repars pas de zéro.',
    refs: ['schoenfeld2017load', 'kassiano2022'] };
}

/** Remplace un exercice qui stagne par une variante du même mouvement (charge estimée prudemment). */
function swapForPlateau(day: Day, i: number, h: HistItem[], off: number, q: number): Pick<CoachEntry, 'kind' | 'text' | 'why' | 'refs'> | null {
  const ex = day.exercises[i];
  const equipment = state.program.meta?.equipment || 'gym';
  const alts = alternativesFor(ex, { equipment }, day.exercises);
  const alt = alts.find((x) => x.sameMove) || alts[0];
  if (!alt) return null;
  const nx = swapExercise(ex, { goal: state.settings.goal }, alt.def, alt.slot);
  if (ex.baseRange && exerciseType(nx) === exerciseType(ex)) { nx.repMin = ex.baseRange[0]; nx.repMax = ex.baseRange[1]; }
  delete nx.baseRange; delete nx.rangeChangedAt;
  const e1 = smoothedE1(withOffset(h, off), q, repsK(ex)) * 0.8; // prudence : un nouvel exercice ne transfère pas 100 % de la force
  nx.startWeight = Math.max(0, roundTo(sci.loadFor(e1, nx.repMin, q, repsK(nx)) - bwOffset(nx), nx.increment || 2.5));
  nx.autoFrom = ex.name;
  day.exercises[i] = nx;
  return { kind: 'swap', text: `${ex.name} → ${nx.name} (${nx.repMin}–${nx.repMax} reps, départ ~${fmt(nx.startWeight)} kg${nx.bw ? ' de lest' : ''}).`,
    why: `Plateau persistant malgré le changement de fourchette : une variante du même mouvement sollicite le muscle autrement. Charge de départ estimée prudemment (80 % de ton 1RM sur ${ex.name}).`,
    refs: ['kassiano2022'] };
}

/** Détecte les plateaux et ajuste le programme tout seul (mode science). Renvoie le nombre de changements. */
export function autoAdjustPlateaus(): number {
  if (!science() || state.active) return 0;
  const now = Date.now();
  let n = 0;
  for (const d of state.program.days) {
    for (let i = 0; i < d.exercises.length; i++) {
      const ex = d.exercises[i];
      if (!(ex.increment > 0) || !ex.name || now - (ex.autoAt || 0) < 28 * DAY) continue;
      const h = exHistory(ex, { includeDeload: false });
      if (h.length < 4 || (ex.autoAt && h[0].session.date < ex.autoAt)) continue;
      const off = bwOffset(ex);
      const q = targetRir(ex, state.settings);
      const tr = exerciseTrend(withOffset(h, off), q);
      if (!tr || tr.plateauWeeks < 3) continue;
      const prev: Exercise = JSON.parse(JSON.stringify(ex));
      const stage = ex.autoStage || 0;
      // Avec un cycle, les fourchettes de reps tournent déjà : on passe directement à une variante
      const change = state.settings.cycle ? swapForPlateau(d, i, h, off, q) : (stage % 2 === 1 && swapForPlateau(d, i, h, off, q)) || rangeForPlateau(ex);
      if (!change) continue;
      const cur = d.exercises[i];
      cur.autoAt = now;
      cur.autoStage = stage + 1;
      coachLog({ ...change, day: d.name, newId: cur.id, prev, weeks: tr.plateauWeeks });
      n++;
    }
  }
  if (n) programChanged();
  return n;
}

/** Annule un changement automatique : l'exercice d'origine revient (sans redéclencher avant 4 semaines). */
export function undoCoach(id: string): boolean {
  const entry = (state.settings.coachLog || []).find((x) => x.id === id);
  if (!entry || !entry.prev) return false;
  for (const d of state.program.days) {
    const i = d.exercises.findIndex((e) => e.id === entry.newId);
    if (i >= 0) {
      d.exercises[i] = { ...entry.prev, autoAt: Date.now() };
      entry.seen = true; entry.undone = true;
      programChanged();
      return true;
    }
  }
  return false;
}
export function coachSeen(): void { (state.settings.coachLog || []).forEach((x) => { x.seen = true; }); programChanged(); refresh(); }

/* ---------------- Supersets ---------------- */

/** Identifiant de groupe pour chaque exercice (les exercices liés au suivant partagent le même). */
export function groupIds(exs: Pick<Exercise, 'superset'>[]): number[] {
  let g = 0;
  return exs.map((ex, i) => { const id = g; if (!(ex.superset && i < exs.length - 1)) g++; return id; });
}
export function groupLabels(exs: Pick<Exercise, 'superset'>[]): string[] {
  const ids = groupIds(exs);
  return ids.map((id, i) => {
    const size = ids.filter((x) => x === id).length;
    const letter = String.fromCharCode(65 + id);
    return size > 1 ? `${letter}${ids.slice(0, i + 1).filter((x) => x === id).length}` : letter;
  });
}

/* ---------------- Outils : disques & échauffement ---------------- */

function platesFor(total: number): { plates: number[]; rest: number } | null {
  const bar = state.settings.barWeight;
  let side = (total - bar) / 2;
  if (side < 0) return null;
  const out: number[] = [];
  const plates = [...state.settings.plates].sort((a, b) => b - a);
  for (const p of plates) {
    while (side >= p - 1e-9) { out.push(p); side -= p; }
  }
  return { plates: out, rest: Math.round(side * 100) / 100 };
}
export function platesLabel(total: number): string {
  if (!(total > 0)) return '';
  const r = platesFor(total);
  if (!r) return ''; // charge inférieure à la barre : haltères / machine
  if (!r.plates.length && !r.rest) return 'Barre seule';
  return `Par côté : ${r.plates.map(fmt).join(' + ') || '—'}${r.rest ? ` (+${fmt(r.rest)} manquant)` : ''}`;
}
export function warmupSets(weight: number, step: number): [number, number][] {
  const bar = state.settings.barWeight;
  if (!(weight > bar + 5)) return [];
  // Court et spécifique (Ribeiro 2021) : barre seule si la charge est lourde, puis ~50 % × 5 et ~80 % × 2
  const raw: [number, number][] = [...(weight * 0.5 > bar + 10 ? [[bar, 8] as [number, number]] : []), [weight * 0.5, 5], [weight * 0.8, 2]];
  const out: [number, number][] = [];
  for (const [w, r] of raw) {
    const rw = Math.max(bar, roundTo(w, step || 2.5));
    if (rw < weight && !out.some((x) => x[0] === rw)) out.push([rw, r]);
  }
  return out;
}

/* ---------------- Séance en cours ---------------- */

const asLog = (s: ActiveSet): SetLog => ({ weight: s.weight, reps: s.reps, rir: s.rir ?? undefined, fail: s.fail });
const newSet = (weight: number, r: number): ActiveSet => ({ weight, reps: r, target: r, rir: null, done: false });

function markFailure(e: ActiveEntry): void {
  const last = e.sets[e.sets.length - 1];
  if (!last) return;
  last.fail = true;
  last.at = last.target;
  last.est = null;
}

export function startSession(dayId: string, budget: number | null = null): void {
  if (state.active) { toast('Une séance est déjà en cours'); go('today'); return; }
  const day = findDay(dayId);
  if (!day) return;
  if (!day.exercises.length) { toast('Cette séance n\'a aucun exercice'); return; }
  const gids = groupIds(day.exercises);
  const labels = groupLabels(day.exercises);
  const fit = budget ? fitToTime(day.exercises, budget, restFallback(), durationFactor(day)) : null;
  const a: Active = {
    id: uid(), dayId, dayName: day.name, start: Date.now(), notes: '',
    deload: !!(state.settings.deload && state.settings.deload.left > 0) || cycleDeloadWeek(),
    budget: fit && fit.removed && budget ? { minutes: budget, removed: fit.removed } : null,
    entries: day.exercises.map((ex, i) => {
      const plan = planFor(ex);
      let t = computeTarget(ex, plan);
      if (fit && fit.sets[i] < t.reps.length) t = { ...t, reps: t.reps.slice(0, fit.sets[i]) };
      const inGroup = gids.filter((g) => g === gids[i]).length > 1;
      const cyc = plan && !plan.deload ? { ph: plan.key, plan: { repMin: plan.repMin, repMax: plan.repMax, rir: plan.rir, sets: plan.sets } } : {};
      return { ...cyc, exId: ex.id, name: ex.name, note: ex.note || '', label: labels[i], group: inGroup ? `g${gids[i]}` : null,
        rest: restFor(ex), target: t, showWarmup: false, showWhy: false, suggest: null,
        sets: t.reps.map((r) => newSet(t.weight, r)) };
    }),
  };
  state.active = a;
  ui.focusEi = null;
  // Dernière série à l'échec (réglage), ou calibration du RIR toutes les ~2 semaines
  if (!a.deload) {
    const fm = state.settings.failureMode;
    a.entries.forEach((e) => {
      const ex = findEx(e.exId);
      if (fm === 'all' || (fm === 'isolation' && ex && exerciseType(ex) === 'isolation')) markFailure(e);
    });
    if (!a.entries.some((e) => e.sets.some((x) => x.fail)) && calibrationDue()) {
      const pick = [...a.entries].reverse().find((e) => { const ex = findEx(e.exId); return ex && exerciseType(ex) === 'isolation' && !ex.bw; }) || a.entries[a.entries.length - 1];
      markFailure(pick);
      pick.calib = true;
    }
  }
  ui.budget = null;
  save();
  go('today');
  if (fit && fit.removed) toast(`⏱ Séance ajustée à ~${fit.minutes} min : ${fit.removed} série${fit.removed > 1 ? 's' : ''} d'isolation/accessoires en moins`);
}

/** Prochaine série à faire après (ei, si), en respectant l'ordre des supersets. */
export function upcoming(a: Active, ei: number, si: number): { ei: number; si: number } | null {
  const E = a.entries;
  const e = E[ei];
  const firstUndone = (x: ActiveEntry) => x.sets.findIndex((s) => !s.done);
  if (e.group) {
    const members = E.map((_, i) => i).filter((i) => E[i].group === e.group);
    const nxt = members.find((i) => i > ei && E[i].sets[si] && !E[i].sets[si].done);
    if (nxt !== undefined) return { ei: nxt, si };
    let best: { ei: number; si: number } | null = null;
    for (const i of members) { const k = firstUndone(E[i]); if (k >= 0 && (!best || k < best.si)) best = { ei: i, si: k }; }
    if (best) return best;
  } else {
    const k = firstUndone(e);
    if (k >= 0) return { ei, si: k };
  }
  const order = [...E.keys()].filter((i) => i > ei).concat([...E.keys()].filter((i) => i < ei));
  for (const i of order) {
    if (e.group && E[i].group === e.group) continue;
    const k = firstUndone(E[i]);
    if (k >= 0) return { ei: i, si: k };
  }
  return null;
}

export function bestBefore(name: string): number {
  let best = 0;
  for (const s of state.sessions) for (const e of s.entries) if (norm(e.name) === norm(name)) best = Math.max(best, entryBest(e));
  return best;
}

/** Valide / dévalide une série : record, ajustement en direct, minuteur de repos. Renvoie l'exercice à faire défiler. */
export function toggleSet(ei: number, si: number): number | null {
  const a = state.active;
  if (!a) return null;
  const e = a.entries[ei];
  const s = e.sets[si];
  s.done = !s.done;
  e.suggest = null;
  if (s.fail && s.done) s.rir = 0;
  let scrollTo: number | null = null;
  if (s.done) {
    const best = bestBefore(e.name);
    const off = bwOffset(exOfEntry(e));
    const k = repsK(exOfEntry(e) || { name: e.name });
    const v = e1rm(s.weight + off, s.reps, k);
    const sessionBest = Math.max(0, ...e.sets.filter((x, i) => x.done && i !== si).map((x) => e1rm(x.weight + off, x.reps, k)));
    if (best > 0 && v > best && v > sessionBest) toast(`Nouveau record sur ${e.name} ! (1RM est. ${loadLabel(v, off)})`);

    // Ajustement en direct (mode science, RIR noté, séries restantes)
    if (science() && !a.deload && e.sets.some((x, i) => i > si && !x.done)) {
      e.suggest = liveAdjust(entryEx(e), asLog(s), s.target, state.settings, off);
    }

    const up = upcoming(a, ei, si);
    ui.focusEi = up ? up.ei : null; // l'écran passe à l'exercice suivant
    if (up) {
      const nx = a.entries[up.ei];
      const label = `${nx.group ? `${nx.label} · ` : ""}${nx.name} · série ${up.si + 1}`;
      if (e.rest > 0) startTimer(e.rest, label);
      else { stopTimer(); toast(`Enchaîne : ${label}`); }
      if (up.ei !== ei && (e.group || e.sets.every((x) => x.done))) scrollTo = up.ei;
    }
  }
  commit();
  return scrollTo;
}

/** Saisie d'une valeur de série (charge, reps, RIR, RIR estimé). */
export function setValue(ei: number, si: number, f: 'weight' | 'reps' | 'rir' | 'est', raw: string): void {
  const a = state.active;
  if (!a) return;
  const e = a.entries[ei];
  const s = e.sets[si];
  if (f === 'est') { s.est = raw === '' ? null : +raw; save(); return; }
  if (f === 'rir') {
    s.rir = raw === '' ? null : +raw;
    // Si la série est déjà validée, le RIR peut déclencher un ajustement
    if (s.done && science() && !a.deload && e.sets.some((x, i) => i > si && !x.done)) {
      const ex = entryEx(e);
      e.suggest = liveAdjust(ex, asLog(s), s.target, state.settings, bwOffset(ex));
      commit();
      return;
    }
    commit();
    return;
  }
  const old = s[f];
  const v = f === 'reps' ? Math.max(0, Math.round(num(raw, 0))) : Math.max(0, num(raw, 0));
  s[f] = v;
  // La charge modifiée se propage aux séries suivantes non validées qui avaient la même charge
  if (f === 'weight') for (let k = si + 1; k < e.sets.length; k++) if (!e.sets[k].done && e.sets[k].weight === old) e.sets[k].weight = v;
  commit();
}

export function applySuggestion(ei: number): void {
  const e = state.active?.entries[ei];
  if (!e) return;
  const sug = e.suggest;
  if (sug) e.sets.forEach((s) => { if (!s.done) s.weight = sug.weight; });
  e.suggest = null;
  commit();
  toast('Charge ajustée');
}
export function updateEntry(ei: number, fn: (e: ActiveEntry) => void): void {
  const e = state.active?.entries[ei];
  if (!e) return;
  fn(e);
  commit();
}
export function addSet(ei: number): void {
  updateEntry(ei, (e) => {
    const last = e.sets[e.sets.length - 1];
    e.sets.push(newSet(last?.weight || 0, last?.target || 8));
  });
}
export function removeSet(ei: number): void { updateEntry(ei, (e) => { if (e.sets.length > 1) e.sets.pop(); }); }
export function setNotes(v: string): void { if (state.active) { state.active.notes = v; save(); } }

export function finishSession(): void {
  const a = state.active;
  if (!a) return;
  const entries: Entry[] = a.entries
    .map((e) => {
      const out: Entry = { exId: e.exId, name: e.name,
        sets: e.sets.filter((s) => s.done).map(({ weight, reps, rir, fail, est, at }) => {
          const o: SetLog = isNum(rir) ? { weight, reps, rir } : { weight, reps };
          if (fail) { o.fail = true; o.rir = 0; if (isNum(est)) { o.est = est; o.at = at; } }
          return o;
        }) };
      if (e.ph && !a.deload) { out.ph = e.ph; const ex = entryEx(e); if (ex) out.q = targetRir(ex, state.settings); }
      return out;
    })
    .filter((e) => e.sets.length);
  if (!entries.length) {
    if (confirm('Aucune série validée. Abandonner la séance ?')) cancelSession(true);
    return;
  }
  const notDone = a.entries.reduce((n, e) => n + e.sets.filter((s) => !s.done).length, 0);
  if (notDone && !confirm(`${notDone} série(s) non validée(s) seront ignorées. Terminer quand même ?`)) return;

  const prs: Session['prs'] = [];
  for (const e of entries) {
    const before = bestBefore(e.name);
    const now = entryBest(e);
    if (before > 0 && now > before) prs.push({ name: e.name, value: now, before });
  }
  const session: Session = { id: a.id, dayId: a.dayId, dayName: a.dayName, date: a.start, end: Date.now(), notes: a.notes.trim(), entries, prs };
  if (a.deload) session.deload = true;
  state.sessions.push(session);
  state.active = null;
  if (a.deload && state.settings.deload) {
    state.settings.deload.left--;
    if (state.settings.deload.left <= 0) {
      state.settings.deload = null;
      state.settings.lastDeloadAt = Date.now();
      toast('Décharge terminée : la progression reprend');
    }
    Sync.profileChanged();
  } else if (a.deload) { state.settings.lastDeloadAt = Date.now(); Sync.profileChanged(); }
  stopTimer();
  save();
  Sync.sessionChanged(session.id);
  autoAdjustPlateaus();
  ui.summaryId = session.id;
  go('summary');
}

export function cancelSession(force = false): void {
  if (!force && !confirm('Abandonner la séance en cours ? Rien ne sera enregistré.')) return;
  state.active = null;
  stopTimer();
  commit();
}

/* ----- Remplacement en séance (machine occupée, douleur…) ----- */

export function sessionAlternatives(ei: number): ReturnType<typeof alternativesFor> {
  const a = state.active!;
  const e = a.entries[ei];
  const base = exOfEntry(e) || { name: e.name, muscles: inferExercise(e.name)?.muscles || [] };
  const others = a.entries.filter((_, i) => i !== ei).map((x) => ({ name: x.name }));
  return alternativesFor(base, { equipment: state.program.meta?.equipment || 'gym' }, [...others, { name: e.name }]);
}

/**
 * Remplace l'exercice ei de la séance en cours.
 * reason : 'busy' (machine occupée), 'pain' (douleur), 'other'.
 * Douleur : notée sur l'exercice du programme ; 2 fois en 60 jours → remplacement définitif dans le programme.
 */
export function swapInSession(ei: number, def: ExDef | null, slot: string | null, customName: string | null, reason: 'busy' | 'pain' | 'other'): string {
  const a = state.active!;
  const e = a.entries[ei];
  const base: Exercise = exOfEntry(e) || { id: e.exId, name: e.name, sets: e.sets.length, repMin: e.target.reps[0], repMax: e.target.reps[0] + 4,
    rest: e.rest, type: 'compound', muscles: [], increment: 2.5, startWeight: 0, rir: null, note: '', superset: false };
  let nx = swapExercise(base, { goal: state.settings.goal }, def, def ? (slot || '') : (customName || ''));
  const inProgram = findExByName(nx.name);
  if (inProgram) nx = inProgram; // déjà dans le programme : on garde son historique et ses réglages
  const plan = planFor(nx);
  const t = computeTarget(nx, plan);
  const done = e.sets.filter((x) => x.done);
  const remaining = Math.max(1, e.sets.length - done.length);
  const entry: ActiveEntry = { ...(plan && !plan.deload && !a.deload ? { ph: plan.key, plan: { repMin: plan.repMin, repMax: plan.repMax, rir: plan.rir, sets: plan.sets } } : {}), exId: nx.id, exDef: inProgram ? undefined : nx, name: nx.name, note: nx.note || '', label: e.label, group: e.group,
    rest: e.group ? e.rest : restFor(nx), target: t, showWarmup: false, showWhy: false, suggest: null, swappedFrom: e.name,
    sets: Array.from({ length: remaining }, (_, k) => newSet(t.weight, t.reps[Math.min(k, t.reps.length - 1)] ?? nx.repMin)) };
  if (done.length) { e.sets = done; a.entries.splice(ei + 1, 0, entry); } else a.entries[ei] = entry;

  let msg = `${e.name} → ${nx.name}`;
  const progEx = findEx(e.exId);
  if (reason === 'pain' && progEx) {
    const now = Date.now();
    progEx.pain = [...(progEx.pain || []).filter((t0) => now - t0 < 60 * DAY), now];
    if (progEx.pain.length >= 2) {
      // Remplacement définitif dans le programme
      for (const d of state.program.days) {
        const i = d.exercises.findIndex((x) => x.id === progEx.id);
        if (i < 0) continue;
        const prev: Exercise = JSON.parse(JSON.stringify(progEx));
        const repl = def ? swapExercise(progEx, { goal: state.settings.goal }, def, slot || '') : swapExercise(progEx, { goal: state.settings.goal }, null, customName || '');
        d.exercises[i] = repl;
        coachLog({ kind: 'pain', text: `${progEx.name} → ${repl.name} dans ton programme.`, day: d.name, newId: repl.id, prev,
          why: 'Douleur signalée 2 fois en moins de 2 mois sur cet exercice : je le remplace par une alternative qui travaille les mêmes muscles. Si la douleur persiste, consulte un professionnel de santé.', refs: [] });
      }
      msg += ' · remplacé dans ton programme';
    } else {
      msg += ' · douleur notée (si elle revient, je le remplacerai dans le programme)';
    }
    programChanged();
  }
  ui.swapEntry = null;
  commit();
  toast(msg);
  return msg;
}

/* ---------------- Décharge ---------------- */

export function deloadStatus(): { reason: string; refs: string[] } | null {
  const st = state.settings;
  if (!science() || (st.deload && st.deload.left > 0) || Date.now() < (st.deloadSnooze || 0)) return null;
  if (st.cycle) return null; // les décharges sont planifiées par le cycle
  const trends = [];
  for (const d of state.program.days) for (const ex of d.exercises) {
    trends.push(exerciseTrend(withOffset(exHistory(ex, { includeDeload: false }), bwOffset(ex)), targetRir(ex, st)));
  }
  const first = state.sessions[0]?.date || Date.now();
  const since = Math.floor((Date.now() - Math.max(st.lastDeloadAt || 0, first)) / WEEK);
  return deloadAdvice(trends, since);
}
export function startDeload(): void {
  state.settings.deload = { left: Math.max(2, state.program.days.filter((d) => d.exercises.length).length) };
  programChanged(); refresh();
  toast('Décharge activée pour tes prochaines séances');
}
export function stopDeload(): void { state.settings.deload = null; state.settings.lastDeloadAt = Date.now(); programChanged(); refresh(); }
export function snoozeDeload(): void { state.settings.deloadSnooze = Date.now() + WEEK; programChanged(); refresh(); }

/** Séance suggérée : celle qui suit la dernière faite. */
export function nextDay(): Day | null {
  const days = state.program.days;
  if (!days.length) return null;
  const last = state.sessions[state.sessions.length - 1];
  if (!last) return days[0];
  const i = days.findIndex((d) => d.id === last.dayId);
  return days[(i + 1) % days.length] || days[0];
}

/* ---------------- Édition du programme ---------------- */

export function move<T>(arr: T[], i: number, dir: number): void {
  const j = i + dir;
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
}
/**
 * Déplace un exercice de `from` à `to` dans sa séance (glisser-déposer ou flèches).
 * Supersets : l'exercice quitte son groupe ; posé au milieu d'un groupe, il le rejoint,
 * pour que les exercices liés restent toujours côte à côte.
 */
export function moveExercise(di: number, from: number, to: number): void {
  editProgram((p) => {
    const list = p.days[di]?.exercises;
    if (!list || from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return;
    const x = list[from];
    // Dernier de son groupe : le précédent ne doit pas se lier à ce qui suivait
    if (from > 0 && list[from - 1].superset && !x.superset) list[from - 1].superset = false;
    x.superset = false;
    list.splice(from, 1);
    list.splice(to, 0, x);
    if (to > 0 && list[to - 1].superset) x.superset = true;
  });
}
/** Déplace une séance dans la rotation. */
export function moveDay(from: number, to: number): void {
  editProgram((p) => {
    if (to < 0 || to >= p.days.length || from === to) return;
    const [d] = p.days.splice(from, 1);
    p.days.splice(to, 0, d);
  });
  if (ui.reorder === from) ui.reorder = to;
  refresh();
}
/** Nom de la copie : « Haut A » → « Haut B » (première lettre libre), sinon « Jambes (copie) ». */
export function copyDayName(name: string, taken: string[]): string {
  const used = new Set(taken.map(norm));
  const m = /^(.*?)\s*([A-Z])$/.exec(name.trim());
  if (m) {
    for (let c = m[2].charCodeAt(0) + 1; c <= 90; c++) {
      const n = `${m[1]} ${String.fromCharCode(c)}`.trim();
      if (!used.has(norm(n))) return n;
    }
  }
  let n = `${name.trim()} (copie)`;
  for (let k = 2; used.has(norm(n)); k++) n = `${name.trim()} (copie ${k})`;
  return n;
}
/** Duplique une séance juste après l'originale. Les exercices gardent leur nom, donc leur historique et leurs charges. */
export function duplicateDay(di: number): string | null {
  const src = state.program.days[di];
  if (!src) return null;
  const d: Day = JSON.parse(JSON.stringify(src));
  d.id = uid();
  d.name = copyDayName(src.name, state.program.days.map((x) => x.name));
  for (const e of d.exercises) { e.id = uid(); delete e.pain; }
  // Placée après la dernière séance de la même série (« Haut A », « Haut B »… → après « Haut B »), sinon juste après l'originale
  const fam = /^(.*?)\s*[A-Z]$/.exec(d.name)?.[1].trim();
  let at = di;
  if (fam !== undefined) state.program.days.forEach((x, i) => { if (/^(.*?)\s*[A-Z]$/.exec(x.name.trim())?.[1].trim() === fam) at = Math.max(at, i); });
  ui.reorder = null;
  editProgram((p) => { p.days.splice(at + 1, 0, d); });
  toast(`« ${d.name} » créée à partir de « ${src.name} »`);
  return d.id;
}
/** Modifie le programme puis sauvegarde + synchronise. */
export function editProgram(fn: (p: Program) => void): void {
  fn(state.program);
  for (const d of state.program.days) if (d.exercises.length) d.exercises[d.exercises.length - 1].superset = false;
  programChanged();
  refresh();
}
export function addExercise(di: number): string {
  const ex = newExercise('', 3, 8, 12, 2.5, 0);
  editProgram((p) => { p.days[di].exercises.push(ex); });
  ui.openEx.add(ex.id);
  refresh();
  return ex.id;
}
/** Champ texte/numérique d'un exercice. */
export function setExerciseField(di: number, xi: number, key: string, raw: string): void {
  const ex = state.program.days[di]?.exercises[xi];
  if (!ex) return;
  if (key === 'name' || key === 'note') (ex as unknown as Record<string, string>)[key] = raw;
  else if (key === 'rest' || key === 'rir') ex[key] = raw.trim() === '' ? null : Math.max(0, Math.round(num(raw, 0)));
  else if (key === 'sets' || key === 'repMin' || key === 'repMax') ex[key] = Math.max(key === 'sets' ? 1 : 0, Math.round(num(raw, ex[key])));
  else if (key === 'increment' || key === 'startWeight') ex[key] = Math.max(0, num(raw, 0));
  programChanged();
}
/** Fin de saisie du nom : les muscles sont devinés (tant qu'ils n'ont pas été choisis à la main). */
export function exerciseNameDone(di: number, xi: number): void {
  const ex = state.program.days[di]?.exercises[xi];
  if (!ex) return;
  if (ex.autoMuscles !== false) {
    const inf = inferExercise(ex.name);
    if (inf) {
      ex.muscles = inf.muscles; ex.type = inf.type;
      // Pas de progression usuel, tant qu'il n'a pas été changé à la main (2,5 kg ou 1 kg par défaut)
      if (ex.increment === 2.5 || ex.increment === 1) ex.increment = defaultIncrement(inf.type);
    }
    const f = inferBodyweight(ex.name);
    if (f) { ex.bw = true; ex.bwFactor = f; }
  }
  if (ex.repMin > ex.repMax) [ex.repMin, ex.repMax] = [ex.repMax, ex.repMin];
  programChanged();
  refresh();
}
/** Muscle principal (compte 1 série par série) ; il sort des secondaires s'il y était. */
export function setPrimaryMuscle(di: number, xi: number, m: string): void {
  editProgram((p) => {
    const ex = p.days[di].exercises[xi];
    const rest = ex.muscles.slice(1).filter((x) => x !== m);
    ex.muscles = m ? [m as MuscleId, ...rest] : [];
    ex.autoMuscles = false;
  });
}

/** Ajoute ou retire un muscle secondaire (compte une demi-série par série), en nombre libre. */
export function toggleSecondaryMuscle(di: number, xi: number, m: MuscleId): void {
  editProgram((p) => {
    const ex = p.days[di].exercises[xi];
    if (!ex.muscles.length) return;
    const [primary, ...rest] = ex.muscles;
    if (m === primary) return;
    ex.muscles = [primary, ...(rest.includes(m) ? rest.filter((x) => x !== m) : [...rest, m])];
    ex.autoMuscles = false;
  });
}

/* ---------------- Programmes & générateur ---------------- */

export function cloneProgram(p: Program, name?: string): Program {
  const c: Program = JSON.parse(JSON.stringify(p));
  delete c.library;
  c.id = uid(); c.name = name || `${p.name} (copie)`;
  c.days.forEach((d) => { d.id = uid(); d.exercises.forEach((e) => { e.id = uid(); }); });
  return c;
}
export function activateProgram(id: string): boolean {
  if (state.active) { toast('Termine ou abandonne la séance en cours avant de changer de programme'); return false; }
  const lib = state.program.library || [];
  const next = lib.find((p) => p.id === id);
  if (!next) return false;
  const { library: _l, ...cur } = state.program;
  state.program = { ...next, library: [...lib.filter((p) => p.id !== id), cur] };
  migrate(state);
  const m = state.program.meta;
  if (m && m.generated) {
    state.settings.daysPerWeek = m.days;
    state.settings.volumeTarget = m.volume;
    state.settings.goal = m.goal === 'strength' ? 'strength' : 'hypertrophy';
  }
  ui.openEx.clear();
  programChanged();
  return true;
}
export function findProgram(id: string): Program | undefined {
  return id === state.program.id ? state.program : (state.program.library || []).find((p) => p.id === id);
}

export function genParams(): NonNullable<typeof ui.gen> {
  if (!ui.gen) {
    const st = state.settings;
    const p: GenParams = { goal: st.goal === 'strength' ? 'strength' : 'hypertrophy', days: Math.min(6, Math.max(2, st.daysPerWeek || 3)), duration: 60,
      level: 'intermediate', equipment: 'gym', volume: st.volumeTarget || 'optimal', variation: 'core', priorities: [], trend: true, seed: 0 };
    ui.gen = { p, result: null };
  }
  return ui.gen;
}
export function runGenerator(again = false): void {
  const g = genParams();
  if (again) g.p.seed = (g.p.seed || 0) + 1;
  g.result = generateProgram(g.p);
  ui.genSwap = null;
  refresh();
  setTimeout(() => document.getElementById('gen-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
}
function applyGenChange(): void {
  const g = genParams();
  if (!g.result) return;
  const prog = g.result.program;
  for (const d of prog.days) if (d.exercises.length) d.exercises[d.exercises.length - 1].superset = false;
  const tn = trendNote(prog);
  g.result.notes = g.result.notes.filter((n) => n.kind !== 'trend');
  if (tn) g.result.notes.splice(Math.min(3, g.result.notes.length), 0, tn);
  ui.genSwap = null;
  refresh();
}
/** Remplace (alternative k, ou nom libre) ou retire un exercice de l'aperçu du programme généré. */
export function genSwap(action: 'alt' | 'custom' | 'remove', k?: number, customName?: string): void {
  const g = genParams();
  const pos = ui.genSwap;
  const day = pos && g.result?.program.days[pos.di];
  const ex = day && pos ? day.exercises[pos.xi] : undefined;
  if (!g.result || !day || !ex || !pos) return;
  if (action === 'remove') {
    if (day.exercises.length <= 1) { toast('Garde au moins un exercice'); return; }
    if (pos.xi > 0 && day.exercises[pos.xi - 1].superset) day.exercises[pos.xi - 1].superset = ex.superset;
    day.exercises.splice(pos.xi, 1);
    applyGenChange(); toast('Exercice retiré'); return;
  }
  let next: Exercise;
  let def: ExDef | undefined;
  if (action === 'alt') {
    const alt = alternativesFor(ex, g.p, day.exercises)[k ?? -1];
    if (!alt) return;
    def = alt.def;
    next = swapExercise(ex, g.p, alt.def, alt.slot);
  } else {
    const name = (customName || '').trim();
    if (!name) { toast('Écris le nom de l\'exercice'); return; }
    next = swapExercise(ex, g.p, null, name);
  }
  // Même exercice dans d'autres séances (socle) : on le remplace partout pour garder la fréquence par mouvement
  let count = 0;
  for (const dd of g.result.program.days) {
    dd.exercises.forEach((x, i) => {
      if (x.name !== ex.name || dd.exercises.some((y) => y.name === next.name)) return;
      dd.exercises[i] = x === ex ? next : swapExercise(x, g.p, def ? findDef(next.name) : null, def ? (next.slot || '') : next.name);
      count++;
    });
  }
  if (!count) day.exercises[pos.xi] = next;
  applyGenChange();
  toast(`${ex.name} → ${next.name}${count > 1 ? ` (dans ${count} séances)` : ''}`);
}
export function saveGenerated(use: boolean): void {
  const g = genParams();
  if (!g.result) return;
  const prog = g.result.program;
  state.program.library = [...(state.program.library || []), prog];
  if (use) {
    if (!activateProgram(prog.id)) { programChanged(); refresh(); return; }
    toast('Programme activé');
    ui.gen = null;
    go('today');
  } else {
    programChanged(); toast('Programme enregistré'); ui.gen = null; go('programs');
  }
}
/** Saisie rapide : ouvre l'écran avec une première séance vide. */
export function openQuick(): void {
  if (!ui.quick) ui.quick = { days: [{ name: 'Séance A', text: '' }] };
  go('quick');
}
/** Crée et active le programme écrit en texte (une ligne par exercice). */
export function createQuickProgram(): boolean {
  if (state.active) { toast('Termine la séance en cours d\'abord'); return false; }
  const q = ui.quick;
  if (!q) return false;
  const days = q.days.map((d, i) => ({ name: d.name.trim() || `Séance ${String.fromCharCode(65 + i)}`, lines: parseQuickText(d.text) }))
    .filter((d) => d.lines.length);
  if (!days.length) { toast('Écris au moins un exercice'); return false; }
  const p: Program = { id: uid(), name: 'Mon programme', musclesRev: 2, days: days.map((d) => ({
    id: uid(), name: d.name,
    exercises: d.lines.map((l) => newExercise(l.name, l.sets, l.repMin, l.repMax, l.increment, l.weight,
      { muscles: l.muscles, type: l.type, bw: l.bw, bwFactor: l.bwFactor })),
  })) };
  state.program.library = [...(state.program.library || []), p];
  if (!activateProgram(p.id)) return false;
  state.settings.daysPerWeek = Math.min(7, Math.max(1, days.length));
  ui.quick = null;
  programChanged();
  toast('Programme créé : ta première séance t\'attend');
  go('today');
  return true;
}

export function newEmptyProgram(): void {
  if (state.active) { toast('Termine la séance en cours d\'abord'); return; }
  const p: Program = { id: uid(), name: 'Nouveau programme', musclesRev: 2, days: [{ id: uid(), name: 'Séance A', exercises: [] }] };
  state.program.library = [...(state.program.library || []), p];
  activateProgram(p.id);
  go('program');
}

/* ---------------- Objectifs, historique, données ---------------- */

export function addGoal(name: string, target: number): boolean {
  if (!name || !(target > 0)) { toast('Choisis un exercice et une charge'); return false; }
  // Exercice au poids du corps : la cible saisie est le lest
  state.settings.goals = [...(state.settings.goals || []), { id: uid(), name, target, ...(nameOffset(name) > 0 ? { added: true } : {}) }];
  ui.goalForm = false;
  programChanged(); refresh();
  return true;
}
export function deleteGoal(id: string): void { state.settings.goals = (state.settings.goals || []).filter((g) => g.id !== id); programChanged(); refresh(); }

export function deleteSession(id: string): void {
  if (!confirm('Supprimer définitivement cette séance de l\'historique ?')) return;
  state.sessions = state.sessions.filter((s) => s.id !== id);
  save(); Sync.sessionDeleted(id); refresh();
}

export function exportData(): void {
  const blob = new Blob([JSON.stringify({ app: 'muscu-log', version: 2, exportedAt: new Date().toISOString(), program: state.program, settings: state.settings, sessions: state.sessions }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `muscu-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Sauvegarde exportée');
}
export function importData(file: File | undefined): void {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const data = JSON.parse(String(r.result));
      if (!data.program || !Array.isArray(data.sessions)) throw new Error('format');
      if (!confirm(`Importer ${data.sessions.length} séance(s) ? Les données actuelles seront remplacées.`)) return;
      const { app: _a, version: _v, exportedAt: _e, sync: _s, ...rest } = data;
      const keepSync = state.sync;
      replaceState(migrate(rest));
      state.sync = keepSync;
      save(); Sync.allChanged(); refresh(); toast('Données importées');
    } catch { toast('Fichier invalide'); }
  };
  r.readAsText(file);
}
export function resetAll(): void {
  if (!(confirm('Effacer TOUTES les données (programme + historique) ? Pense à exporter avant.') && confirm('Vraiment sûr ?'))) return;
  localStorage.removeItem(STORAGE_KEY);
  replaceState(freshState());
  stopTimer();
  commit();
  toast('Données effacées');
}
