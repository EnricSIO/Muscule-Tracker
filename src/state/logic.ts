/* ============================================================
   Logique de l'app : progression, séance en cours, coach automatique,
   programmes, objectifs, import/export.
   Chaque action modifie `state` / `ui` puis appelle commit() ou refresh().
   ============================================================ */
import {
  deloadAdvice, estimateMinutes, exerciseTrend, exerciseType, fitToTime, inferBodyweight, inferExercise,
  liveAdjust, targetRir, adjust, repsK,
} from '../engine/science';
import { alternativesFor, findDef, generateProgram, swapExercise, trendNote, type ExDef } from '../engine/generator';
import { isNum, uid } from '../engine/util';
import { DEFAULT_SCHEME, defaultIncrement } from '../engine/exercise-defaults';
import { type CycleMode, type CyclePos, type ExPlan } from '../engine/cycle';
import type {
  Active, ActiveEntry, ActiveSet, Day, Entry, Exercise, GenParams, HistItem, MuscleId, Program, Session, SetLog, Target,
} from '../engine/types';
import * as C from '../engine/coach';
import * as Sync from '../sync/sync';
import { commit, go, migrate, newExercise, refresh, save, science, state, toast, ui, replaceState, freshState, STORAGE_KEY } from './store';
import { DAY, WEEK, fmt, norm, num, startOfWeek } from './format';
import { startTimer, stopTimer } from './timer';

/** Contexte du coach : l'état courant de l'app. */
export const ctx = (): C.Ctx => ({ program: state.program, sessions: state.sessions, settings: state.settings, now: Date.now() });

/** Le programme ou les réglages ont changé : sauvegarde + synchro. */
export function programChanged(): void { save(); Sync.profileChanged(); }

/* ---------------- Recherches ---------------- */

export const findEx = (exId: string | undefined): Exercise | null => C.findEx(ctx(), exId);
export const findExByName = (name: string): Exercise | null => C.findExByName(ctx(), name);
/** Exercice d'une entrée de séance : celui du programme, ou celui choisi en remplacement pendant la séance. */
export function exOfEntry(e: Pick<ActiveEntry, 'exId' | 'name'> & { exDef?: Exercise }): Exercise | null {
  return findEx(e.exId) || e.exDef || findExByName(e.name);
}
/** Exercice d'une entrée de séance, avec les paramètres du cycle (fourchette, RIR) de ce jour-là. */
export function entryEx(e: Pick<ActiveEntry, 'exId' | 'name' | 'plan'> & { exDef?: Exercise }): Exercise | null {
  const ex = exOfEntry(e);
  return ex && e.plan ? { ...ex, ...e.plan, rir: e.plan.rir ?? ex.rir, rangeChangedAt: undefined } : ex;
}
export const findDay = (dayId: string | null): Day | null => C.findDay(ctx(), dayId);

/** Entrées passées d'un exercice (plus récente d'abord). */
export const exHistory = (ref: Exercise | string, opts: { includeDeload?: boolean } = {}): (HistItem & { session: Session; entry: Entry })[] =>
  C.exHistory(ctx(), ref, opts);

import { topWeight, e1rm, roundTo, loadLabel, groupIds, groupLabels } from '../engine/coach';
export { topWeight, e1rm, roundTo, loadLabel, groupIds, groupLabels };
export const bwOffset = (ex: Partial<Exercise> | null | undefined): number => C.bwOffset(ctx(), ex);
export const entryOffset = (entry: Pick<Entry, 'exId' | 'name'>): number => C.entryOffset(ctx(), entry);
/** Part du poids du corps d'un exercice, retrouvé par son nom. */
export const nameOffset = (name: string): number => bwOffset(findExByName(name));
/** Meilleur 1RM estimé d'une séance (Epley, poids du corps compris pour les exercices lestés). */
export const entryBest = (entry: Pick<Entry, 'exId' | 'name' | 'sets'>): number => C.entryBest(ctx(), entry);
export const volume = (entries: { sets: SetLog[] }[]): number => entries.reduce((a, e) => a + e.sets.reduce((b, s) => b + s.weight * s.reps, 0), 0);

export const restFallback = (): number | undefined => C.restFallback(ctx());
export const restFor = (ex: Partial<Exercise> | null): number => C.restFor(ctx(), ex);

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

/* ---------------- Cycles (périodisation) ---------------- */

/** Position dans le cycle en cours (null : pas de périodisation, ou mode classique). */
export const cyclePos = (now = Date.now()): CyclePos | null => C.cyclePos(ctx(), now);
export const cycleDeloadWeek = (): boolean => C.cycleDeloadWeek(ctx());
/** Paramètres de la semaine pour un exercice (null sans cycle). */
export const planFor = (ex: Exercise): ExPlan | null => C.planFor(ctx(), ex);

/** Choisit le mode de cycle (null = aucun) ; un nouveau cycle commence cette semaine. */
export function setCycle(mode: CycleMode | null): void {
  state.settings.cycle = mode ? { mode, start: startOfWeek(Date.now()) } : null;
  programChanged(); refresh();
}

export const computeTarget = (ex: Exercise, plan: ExPlan | null = planFor(ex)): Target => C.computeTarget(ctx(), ex, plan);

export const KIND_LABEL: Record<Target['kind'], string> = {
  phase: 'Phase', reset: '↻ Relance', start: 'Nouveau', up: '↑ Charge', reps: '+ reps', retry: 'Consolide', down: '↓ Charge', deload: 'Décharge', max: 'Top', manual: 'Réglée',
};

/* ---------------- Échec & calibration du RIR ---------------- */

/** Biais de RIR personnel, appliqué à tous les calculs du moteur. */
export const rirBiasInfo = (): { bias: number; raw: number; n: number; last: number } => C.rirBiasInfo(ctx());
/** Biais de RIR personnel (calibration) appliqué aux calculs. */
export const rirBias = (): number => C.rirBias(ctx());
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

/** Détecte les plateaux et ajuste le programme tout seul (mode science). Renvoie le nombre de changements. */
export function autoAdjustPlateaus(): number {
  if (state.active) return 0;
  const n = C.autoAdjustPlateaus(ctx());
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

export const bestBefore = (name: string): number => C.bestBefore(ctx(), name);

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
      e.suggest = liveAdjust(entryEx(e), asLog(s), s.target, state.settings, off, rirBias());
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
      e.suggest = liveAdjust(ex, asLog(s), s.target, state.settings, bwOffset(ex), rirBias());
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

  const session: Session = { id: a.id, dayId: a.dayId, dayName: a.dayName, date: a.start, end: Date.now(), notes: a.notes.trim(), entries };
  if (a.deload) session.deload = true;
  const c = ctx();
  session.prs = C.sessionPRs(c, entries);
  state.sessions.push(session);
  state.active = null;
  if (a.deload) {
    if (C.applyDeload(c, session)) toast('Décharge terminée : la progression reprend');
    Sync.profileChanged();
  }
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
        C.coachLog(ctx(), { kind: 'pain', text: `${progEx.name} → ${repl.name} dans ton programme.`, day: d.name, newId: repl.id, prev,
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
    trends.push(exerciseTrend(adjust(exHistory(ex, { includeDeload: false }), bwOffset(ex), rirBias()), targetRir(ex, st)));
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
export const nextDay = (): Day | null => C.nextDay(ctx());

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
  const d0 = DEFAULT_SCHEME.compound;
  const ex = newExercise('', d0.sets, d0.repMin, d0.repMax, 2.5, 0);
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
  else if (key === 'rest' || key === 'rir' || key === 'sets' || key === 'repMin' || key === 'repMax') {
    const before = ex[key];
    if (key === 'rest' || key === 'rir') ex[key] = raw.trim() === '' ? null : Math.max(0, Math.round(num(raw, 0)));
    else ex[key] = Math.max(key === 'sets' ? 1 : 0, Math.round(num(raw, ex[key])));
    // Fourchette de reps ou effort visé changés : la charge est recalculée depuis le 1RM estimé
    // (le nombre de séries, lui, ne change pas la charge par série)
    const h = ex[key] !== before ? exHistory(ex) : [];
    if (key !== 'rest' && key !== 'sets' && h.length) {
      ex.rangeChangedAt = Date.now();
      delete ex.setWeight;
    }
    // Séries changées : la dernière séance reste jugée sur le nombre prévu à l'époque
    if (key === 'sets' && h.length && isNum(before)) {
      const pending = ex.setsChange && ex.setsChange.at > h[0].session.date;
      ex.setsChange = { at: Date.now(), before: pending ? ex.setsChange!.before : before };
    }
  }
  else if (key === 'increment' || key === 'startWeight') ex[key] = Math.max(0, num(raw, 0));
  else if (key === 'curWeight') {
    // Charge de la prochaine séance, réglée à la main (vide : l'app reprend son calcul)
    if (raw.trim() === '') delete ex.setWeight;
    else ex.setWeight = { w: ex.bw ? num(raw, 0) : Math.max(0, num(raw, 0)), at: Date.now() };
  }
  programChanged();
}
/** Fin de saisie du nom : les muscles sont devinés (tant qu'ils n'ont pas été choisis à la main). */
export function exerciseNameDone(di: number, xi: number): void {
  const ex = state.program.days[di]?.exercises[xi];
  if (!ex) return;
  if (ex.autoMuscles !== false) {
    const inf = inferExercise(ex.name);
    if (inf) {
      // Séries et reps encore à leur valeur par défaut : on prend celles du type d'exercice (10–15 en isolation)
      const d0 = DEFAULT_SCHEME.compound;
      if (ex.sets === d0.sets && ex.repMin === d0.repMin && ex.repMax === d0.repMax) Object.assign(ex, DEFAULT_SCHEME[inf.type]);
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
/** Fin de saisie d'un champ chiffré : fourchette remise dans l'ordre, sans toucher aux autres réglages. */
export function exerciseFieldDone(di: number, xi: number): void {
  const ex = state.program.days[di]?.exercises[xi];
  if (!ex) return;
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
/** Ouvre l'exercice dans l'éditeur du programme, tous ses réglages affichés (depuis la feuille du jour). */
export function editExerciseSettings(exId: string): void {
  if (!state.program.days.some((d) => d.exercises.some((e) => e.id === exId))) return;
  ui.openEx.add(exId); ui.exAdv.add(exId); ui.reorder = null;
  go('program');
  requestAnimationFrame(() => document.querySelector(`[data-ex="${exId}"]`)?.scrollIntoView({ block: 'start' }));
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
