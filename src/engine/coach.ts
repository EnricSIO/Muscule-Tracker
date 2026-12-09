/* ============================================================
   Coach : cibles de la prochaine séance, records, plateaux, décharge.
   Fonctions pures sur un contexte { program, sessions, settings, now } :
   l'app les appelle avec son état, le serveur (Edge Function `watch`)
   avec les données lues dans la base. Aucune dépendance au navigateur.
   ============================================================ */
import {
  computeRirBias, exerciseTrend, setsPlanned, workSets, exerciseType, repsK, restAfter, sci, scienceTarget, smoothedE1, targetRir, adjust,
  EPLEY_K,
} from './science';
import { alternativesFor, swapExercise } from './generator';
import { isNum, uid } from './util';
import { DUP_ORDER, cyclePosition, exercisePlan, intensityLabel, type CyclePos, type ExPlan } from './cycle';
import type { CoachEntry, Day, Entry, Exercise, HistItem, Program, Session, SetLog, Settings, Target } from './types';
import { DAY, WEEK, fmt, norm, startOfWeek } from '../state/format';

/**
 * Tout ce dont le coach a besoin. `sessions` est trié du plus ancien au plus récent.
 * `rirBias` est calculé à la demande (voir rirBias) et gardé sur le contexte.
 */
export interface Ctx { program: Program; sessions: Session[]; settings: Settings; now: number; rirBias?: number }

export const science = (c: Ctx): boolean => c.settings.engine !== 'classic';

/* ---------------- Recherches ---------------- */

export function findEx(c: Ctx, exId: string | undefined): Exercise | null {
  for (const d of c.program.days) for (const e of d.exercises) if (e.id === exId) return e;
  return null;
}
export function findExByName(c: Ctx, name: string): Exercise | null {
  for (const d of c.program.days) for (const e of d.exercises) if (norm(e.name) === norm(name)) return e;
  return null;
}
export function findDay(c: Ctx, dayId: string | null): Day | null { return c.program.days.find((d) => d.id === dayId) || null; }

/**
 * Entrées passées d'un exercice (plus récente d'abord).
 * Le même exercice (même nom) avec la même fourchette de reps dans une autre séance du programme
 * compte comme le même mouvement : une seule progression, quelle que soit la séance.
 * Si l'exercice n'a jamais été fait (nouveau programme), on reprend l'historique d'un exercice
 * du même nom : la progression continue.
 */
export function exHistory(c: Ctx, ref: Exercise | string, { includeDeload = true } = {}): (HistItem & { session: Session; entry: Entry })[] {
  const id = typeof ref === 'string' ? ref : ref.id;
  const ex = typeof ref === 'string' ? findEx(c, ref) : ref;
  const collect = (match: (x: Entry) => boolean) => {
    const out: (HistItem & { session: Session; entry: Entry })[] = [];
    for (let i = c.sessions.length - 1; i >= 0; i--) {
      const s = c.sessions[i];
      if (!includeDeload && s.deload) continue;
      const e = s.entries.find(match);
      if (e && e.sets.length) out.push({ session: s, entry: e });
    }
    return out;
  };
  const same = (x: Entry) => {
    if (x.exId === id) return true;
    if (!ex || norm(x.name) !== norm(ex.name)) return false;
    const o = findEx(c, x.exId);
    return !!o && o.repMin === ex.repMin && o.repMax === ex.repMax;
  };
  let out = collect(same);
  if (!out.length && ex && ex.name) out = collect((x) => norm(x.name) === norm(ex.name));
  return out;
}

export const topWeight = (entry: { sets: SetLog[] }): number => Math.max(...entry.sets.map((s) => s.weight));
export const e1rm = (w: number, r: number, k = EPLEY_K): number => (w > 0 && r > 0 ? w * (1 + r / k) : 0);
/** Part du poids du corps à ajouter à la charge (exercices lestés). */
export function bwOffset(c: Ctx, ex: Partial<Exercise> | null | undefined): number {
  const bw = c.settings.bodyWeight;
  return ex && ex.bw && bw && bw > 0 ? bw * (ex.bwFactor || 1) : 0;
}
export const entryOffset = (c: Ctx, entry: Pick<Entry, 'exId' | 'name'>): number => bwOffset(c, findEx(c, entry.exId) || findExByName(c, entry.name));
/** Meilleur 1RM estimé d'une séance (Epley, poids du corps compris pour les exercices lestés). */
export function entryBest(c: Ctx, entry: Pick<Entry, 'exId' | 'name' | 'sets'>): number {
  const off = entryOffset(c, entry);
  const k = repsK(findEx(c, entry.exId) || findExByName(c, entry.name) || { name: entry.name });
  return Math.max(0, ...entry.sets.map((s) => e1rm(s.weight + off, s.reps, k)));
}
export function bestBefore(c: Ctx, name: string): number {
  let best = 0;
  for (const s of c.sessions) for (const e of s.entries) if (norm(e.name) === norm(name)) best = Math.max(best, entryBest(c, e));
  return best;
}

export function roundTo(x: number, step: number): number {
  const st = step > 0 ? step : 2.5;
  return Math.round(x / st) * st;
}
export const restFallback = (c: Ctx): number | undefined => (science(c) ? undefined : c.settings.rest);
export function restFor(c: Ctx, ex: Partial<Exercise> | null): number {
  if (!ex) return c.settings.rest;
  return restAfter(ex, restFallback(c));
}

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

/* ---------------- Progression ---------------- */

/** Mode classique : double progression avec incrément fixe et deload après N échecs. */
function classicTarget(c: Ctx, ex: Exercise, h: HistItem[]): Target {
  const n = Math.max(1, ex.sets | 0);
  const fill = (r: number) => Array<number>(n).fill(r);
  const refs = ['helms2016'];
  if (!h.length) {
    return { weight: ex.startWeight || 0, reps: fill(ex.repMin), kind: 'start', refs,
      msg: `Première fois : vise ${ex.repMin}–${ex.repMax} reps propres et ajuste la charge.`,
      why: 'Sans historique, on part de la charge de départ du programme.' };
  }
  const last = h[0].entry;
  const planned0 = setsPlanned(ex, h[0].session.date);
  const { w, sets: top } = workSets(last);
  const work = top.slice(0, planned0); // seules les séries prévues ici comptent (voir judge)
  const did = (i: number): number => work[i]?.reps ?? work[work.length - 1]?.reps ?? ex.repMin;
  const failedAt = (entry: { sets: SetLog[] }, date?: number) => {
    const planned = setsPlanned(ex, date);
    const ws = workSets(entry).sets.slice(0, planned);
    return ws.length < planned || ws.some((s) => s.reps < ex.repMin);
  };
  const why = `Double progression : +1 rep par série jusqu'à ${ex.repMax}, puis +${fmt(ex.increment)} kg et retour à ${ex.repMin} reps.`;

  if (work.length >= planned0 && work.every((s) => s.reps >= ex.repMax)) {
    if (!(ex.increment > 0)) {
      return { weight: w, reps: fill(ex.repMax), kind: 'max', why, refs,
        msg: 'Haut de fourchette atteint Ajoute du lest ou monte la fourchette de reps.' };
    }
    return { weight: w + ex.increment, reps: fill(ex.repMin), kind: 'up', why, refs,
      msg: `${ex.repMax} reps sur toutes les séries → +${fmt(ex.increment)} kg` };
  }
  if (failedAt(last, h[0].session.date)) {
    let fails = 0;
    for (const { entry, session } of h) {
      if (topWeight(entry) !== w || !failedAt(entry, session.date)) break;
      fails++;
    }
    const after = c.settings.deloadAfter;
    if (after > 0 && fails >= after && w > 0) {
      const pct = c.settings.deloadPct;
      const nw = Math.max(0, roundTo(w * (1 - pct / 100), ex.increment));
      return { weight: nw, reps: fill(ex.repMin), kind: 'deload', why, refs,
        msg: `${fails} séances sous ${ex.repMin} reps → deload −${pct} %, on repart plus fort.` };
    }
    return { weight: w, why, refs,
      reps: Array.from({ length: n }, (_, i) => Math.min(ex.repMax, Math.max(ex.repMin, did(i)))),
      kind: 'retry', msg: `Pas encore ${ex.repMin} reps partout → même charge, on retente.` };
  }
  return { weight: w, why, refs,
    reps: Array.from({ length: n }, (_, i) => Math.min(ex.repMax, did(i) + 1)),
    kind: 'reps', msg: 'Même charge, +1 rep par série.' };
}

/* ---------------- Cycles (périodisation) ---------------- */

/** Position dans le cycle en cours (null : pas de périodisation, ou mode classique). */
export function cyclePos(c: Ctx, now = c.now): CyclePos | null {
  const cy = c.settings.cycle;
  if (!cy || !science(c)) return null;
  return cyclePosition(cy, c.settings.goal, now, startOfWeek);
}
export const cycleDeloadWeek = (c: Ctx): boolean => cyclePos(c)?.def.phase === 'deload';

/** Paramètres de la semaine pour un exercice (null sans cycle). */
export function planFor(c: Ctx, ex: Exercise): ExPlan | null {
  const pos = cyclePos(c);
  if (!pos) return null;
  // Ondulatoire : l'intensité tourne à chaque fois que l'exercice est fait dans le cycle
  const k = pos.def.phase === 'dup'
    ? exHistory(c, ex, { includeDeload: false }).filter((h) => h.session.date >= pos.cycleStart && h.entry.ph && DUP_ORDER.includes(h.entry.ph)).length : 0;
  return exercisePlan(pos, { type: exerciseType(ex), repMin: ex.repMin, repMax: ex.repMax, sets: ex.sets }, targetRir(ex, c.settings), k);
}

/** Cible de la prochaine séance d'un exercice. */
export function computeTarget(c: Ctx, ex0: Exercise, plan: ExPlan | null = planFor(c, ex0)): Target {
  const cyc = plan && !plan.deload ? plan : null;
  const ex: Exercise = cyc ? { ...ex0, repMin: cyc.repMin, repMax: cyc.repMax, rir: cyc.rir ?? ex0.rir, sets: cyc.sets, rangeChangedAt: undefined } : ex0;
  const all = exHistory(c, ex0, { includeDeload: false });
  // Avec un cycle, la progression se fait entre séances de la même phase (ou de la même intensité en ondulatoire)
  let h = all;
  if (cyc) {
    const pos = cyclePos(c)!;
    const since = pos.def.phase === 'dup' ? c.now - 6 * WEEK : pos.phaseStart;
    h = all.filter((x) => x.entry.ph === cyc.key && x.session.date >= since);
  }
  const off = bwOffset(c, ex);
  let t = science(c) ? scienceTarget(ex, h, c.settings, off, rirBias(c)) : classicTarget(c, ex, h);
  if (cyc && !h.length && all.length) t = phaseStart(c, ex, all, cyc, off);
  if (t.kind === 'start' && ex.autoFrom) {
    t = { ...t, msg: `Nouvelle variante (remplace ${ex.autoFrom}) : charge de départ estimée prudemment, ajuste si besoin.`,
      why: `L'app a remplacé ${ex.autoFrom} après un plateau. La charge de départ correspond à ~80 % de ton niveau sur l'ancien exercice ; le RIR que tu noteras la recalibrera dès la séance suivante.` };
  }
  if (science(c) && h.length >= 4) {
    const tr = exerciseTrend(adjust(h, off, rirBias(c)), targetRir(ex, c.settings));
    if (tr && tr.plateauWeeks) {
      t = { ...t, plateau: tr.plateauWeeks,
        why: `${t.why} Pas de record depuis ${tr.plateauWeeks} semaines : si ça continue, change de variante ou de fourchette de reps pour relancer la progression.` };
    }
  }
  if (!cyc && science(c)) t = otherSessions(c, ex, all, t, off);
  // Charge réglée à la main depuis la dernière séance : elle prime (la progression repartira de ce qui sera fait)
  const sw = ex0.setWeight;
  if (sw && isNum(sw.w) && sw.at > (all[0]?.session.date || 0)) {
    t = { ...t, weight: sw.w, kind: 'manual',
      msg: `Charge réglée à la main : ${fmt(sw.w)} kg${off ? ' de lest' : ''}.`,
      why: 'Tu as choisi cette charge dans le programme. L\'app reprend la main dès la séance suivante, d\'après les reps et le RIR que tu noteras.' };
  } else
  // Reprise après une pause sur cet exercice : la force se maintient ~4 semaines, puis baisse progressivement
  if (all.length && t.weight + off > 0 && t.kind !== 'start') {
    const gapDays = (c.now - all[0].session.date) / DAY;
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
  const dl = c.settings.deload;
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

/**
 * Le même exercice, fait entre-temps dans une autre séance avec une autre fourchette de reps :
 * la charge suit l'évolution de la force estimée sur toutes les séances (en pourcentage), en
 * partant de la dernière perf faite ici. Le pourcentage plutôt qu'une conversion directe :
 * on est plus fort dans la fourchette qu'on travaille, une perf à 6 reps prédit mal une charge pour 12.
 */
function otherSessions(c: Ctx, ex: Exercise, own: HistItem[], t: Target, off: number): Target {
  if (!own.length || ['start', 'deload', 'manual', 'phase', 'reset'].includes(t.kind) || !(ex.increment > 0)) return t;
  const ownLast = own[0].session.date;
  const named: HistItem[] = [];
  for (let i = c.sessions.length - 1; i >= 0; i--) {
    const s = c.sessions[i];
    if (s.deload) continue;
    const e = s.entries.find((x) => norm(x.name) === norm(ex.name) && x.sets.length);
    if (e) named.push({ session: s, entry: e });
  }
  // Seulement les séances de l'autre fourchette : comparer des 1RM estimés à 6 et à 12 reps fausserait l'écart
  const mine = new Set(own.map((x) => x.session));
  const others = named.filter((x) => !mine.has(x.session as Session));
  const since = others.filter((x) => x.session.date > ownLast);
  const base = others.filter((x) => x.session.date <= ownLast);
  if (!since.length || !base.length) return t;
  const q = targetRir(ex, c.settings);
  const K = repsK(ex);
  const then = smoothedE1(adjust(base, off, rirBias(c)), q, K);
  const now = smoothedE1(adjust(others, off, rirBias(c)), q, K);
  if (!(then > 0) || !(now > 0)) return t;
  const ratio = Math.min(1.075, Math.max(0.925, now / then));
  if (Math.abs(ratio - 1) < 0.02) return t;
  const lastW = topWeight(own[0].entry);
  let nw = Math.max(0, roundTo((t.weight + off) * ratio - off, ex.increment));
  nw = Math.min(nw, Math.max(t.weight, roundTo((lastW + off) * 1.125 - off, ex.increment)));
  if (nw === t.weight) return t;
  const pct = Math.round((ratio - 1) * 100);
  const where = since[0].session.dayName ? ` (${since[0].session.dayName})` : '';
  // Charge plus lourde : on garde les reps de la dernière fois ici, sans en ajouter
  const ownReps = own[0].entry.sets.filter((s) => s.weight === lastW).map((s) => s.reps);
  const reps = nw > t.weight
    ? t.reps.map((r, i) => Math.min(r, Math.max(ex.repMin, Math.min(ex.repMax, ownReps[i] ?? ex.repMin))))
    : t.reps;
  return { ...t, weight: nw, reps, kind: nw > t.weight ? 'up' : 'down',
    msg: `Force ${pct > 0 ? 'en hausse' : 'en baisse'} sur cet exercice dans une autre séance${where} : ${pct > 0 ? '+' : ''}${pct} % → ${fmt(nw)} kg${off ? ' de lest' : ''}.`,
    why: `Tu as fait ${ex.name} dans une autre séance depuis la dernière fois ici, avec une autre fourchette de reps. Ta force estimée (1RM) y a évolué de ${pct > 0 ? '+' : ''}${pct} % : la charge d'ici suit dans la même proportion, en partant de ta dernière perf dans cette fourchette (on est plus fort dans la fourchette qu'on travaille : un pourcentage est plus juste qu'une conversion directe). Ajustement plafonné à ±7,5 %.`,
    refs: [...t.refs, 'epley1985'] };
}

/** Début de phase : charge recalculée depuis le 1RM estimé pour la nouvelle fourchette et le nouveau RIR. */
function phaseStart(c: Ctx, ex: Exercise, all: HistItem[], plan: ExPlan, off: number): Target {
  const q = targetRir(ex, c.settings);
  const n = Math.max(1, ex.sets | 0);
  const lastW = Math.max(0, ...all[0].entry.sets.map((x) => x.weight));
  const base = { rir: q, reps: Array(n).fill(ex.repMin), kind: 'phase' as const, refs: ['zourdos2016', 'helms2018', 'moesgaard2022'] };
  const K = repsK(ex);
  const e1 = smoothedE1(adjust(all, off, rirBias(c)), q, K);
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

/* ---------------- Calibration du RIR ---------------- */

function calibrationSamples(c: Ctx): (SetLog & { t: number; name: string })[] {
  const from = c.settings.rirBiasResetAt || 0;
  const out: (SetLog & { t: number; name: string })[] = [];
  for (let i = c.sessions.length - 1; i >= 0 && out.length < 12; i--) {
    const s = c.sessions[i];
    if (s.date < from) break;
    for (const e of s.entries) for (const set of e.sets) {
      if (set.fail && isNum(set.est) && isNum(set.at)) out.push({ ...set, t: s.date, name: e.name });
    }
  }
  return out;
}
/** Biais de RIR personnel (calibration), appliqué aux RIR notés dans tous les calculs. 0 en mode classique. */
export function rirBias(c: Ctx): number {
  c.rirBias ??= science(c) ? rirBiasInfo(c).bias : 0;
  return c.rirBias;
}
export function rirBiasInfo(c: Ctx): { bias: number; raw: number; n: number; last: number } {
  const samples = calibrationSamples(c);
  return { ...computeRirBias(samples), last: samples[0]?.t || 0 };
}

/* ---------------- Coach automatique : plateaux ---------------- */

export function coachLog(c: Ctx, entry: Omit<CoachEntry, 'id' | 't' | 'seen'>): void {
  const log = c.settings.coachLog || [];
  c.settings.coachLog = [{ id: uid(), t: c.now, seen: false, ...entry }, ...log].slice(0, 30);
}

/** Nouvelle fourchette de reps pour relancer un exercice qui stagne. */
function rangeForPlateau(c: Ctx, ex: Exercise): Pick<CoachEntry, 'kind' | 'text' | 'why' | 'refs'> {
  const [a, b] = [ex.repMin, ex.repMax];
  let r: [number, number];
  if (c.settings.goal === 'strength' && exerciseType(ex) === 'compound') r = b <= 5 ? [5, 8] : [3, 5];
  else if (b <= 10) r = [a + 4, b + 5];
  else r = [Math.max(5, a - 4), Math.max(8, b - 5)];
  ex.baseRange = ex.baseRange || [a, b];
  ex.repMin = r[0]; ex.repMax = r[1];
  ex.rangeChangedAt = c.now;
  return { kind: 'range', text: `${ex.name} : fourchette ${a}–${b} → ${r[0]}–${r[1]} reps.`,
    why: 'Pas de record depuis plus de 3 semaines. Changer de fourchette apporte un stimulus nouveau ; la charge est recalculée depuis ton 1RM estimé, tu ne repars pas de zéro.',
    refs: ['schoenfeld2017load', 'kassiano2022'] };
}

/** Remplace un exercice qui stagne par une variante du même mouvement (charge estimée prudemment). */
function swapForPlateau(c: Ctx, day: Day, i: number, h: HistItem[], off: number, q: number): Pick<CoachEntry, 'kind' | 'text' | 'why' | 'refs'> | null {
  const ex = day.exercises[i];
  const equipment = c.program.meta?.equipment || 'gym';
  const alts = alternativesFor(ex, { equipment }, day.exercises);
  const alt = alts.find((x) => x.sameMove) || alts[0];
  if (!alt) return null;
  const nx = swapExercise(ex, { goal: c.settings.goal }, alt.def, alt.slot);
  if (ex.baseRange && exerciseType(nx) === exerciseType(ex)) { nx.repMin = ex.baseRange[0]; nx.repMax = ex.baseRange[1]; }
  delete nx.baseRange; delete nx.rangeChangedAt;
  const e1 = smoothedE1(adjust(h, off, rirBias(c)), q, repsK(ex)) * 0.8; // prudence : un nouvel exercice ne transfère pas 100 % de la force
  nx.startWeight = Math.max(0, roundTo(sci.loadFor(e1, nx.repMin, q, repsK(nx)) - bwOffset(c, nx), nx.increment || 2.5));
  nx.autoFrom = ex.name;
  day.exercises[i] = nx;
  return { kind: 'swap', text: `${ex.name} → ${nx.name} (${nx.repMin}–${nx.repMax} reps, départ ~${fmt(nx.startWeight)} kg${nx.bw ? ' de lest' : ''}).`,
    why: `Plateau persistant malgré le changement de fourchette : une variante du même mouvement sollicite le muscle autrement. Charge de départ estimée prudemment (80 % de ton 1RM sur ${ex.name}).`,
    refs: ['kassiano2022'] };
}

/** Détecte les plateaux et ajuste le programme (mode science). Modifie c.program / c.settings ; renvoie le nombre de changements. */
export function autoAdjustPlateaus(c: Ctx): number {
  if (!science(c)) return 0;
  let n = 0;
  for (const d of c.program.days) {
    for (let i = 0; i < d.exercises.length; i++) {
      const ex = d.exercises[i];
      if (!(ex.increment > 0) || !ex.name || c.now - (ex.autoAt || 0) < 28 * DAY) continue;
      const h = exHistory(c, ex, { includeDeload: false });
      if (h.length < 4 || (ex.autoAt && h[0].session.date < ex.autoAt)) continue;
      const off = bwOffset(c, ex);
      const q = targetRir(ex, c.settings);
      const tr = exerciseTrend(adjust(h, off, rirBias(c)), q);
      if (!tr || tr.plateauWeeks < 3) continue;
      const prev: Exercise = JSON.parse(JSON.stringify(ex));
      const stage = ex.autoStage || 0;
      // Avec un cycle, les fourchettes de reps tournent déjà : on passe directement à une variante
      const change = c.settings.cycle ? swapForPlateau(c, d, i, h, off, q) : (stage % 2 === 1 && swapForPlateau(c, d, i, h, off, q)) || rangeForPlateau(c, ex);
      if (!change) continue;
      const cur = d.exercises[i];
      cur.autoAt = c.now;
      cur.autoStage = stage + 1;
      coachLog(c, { ...change, day: d.name, newId: cur.id, prev, weeks: tr.plateauWeeks });
      n++;
    }
  }
  return n;
}

/* ---------------- Fin de séance ---------------- */

/** Records battus par une séance, comparés aux séances déjà dans c.sessions. */
export function sessionPRs(c: Ctx, entries: Entry[]): NonNullable<Session['prs']> {
  const prs: NonNullable<Session['prs']> = [];
  for (const e of entries) {
    const before = bestBefore(c, e.name);
    const now = entryBest(c, e);
    if (before > 0 && now > before) prs.push({ name: e.name, value: now, before });
  }
  return prs;
}

/** Effets d'une séance terminée sur les réglages : compteur de décharge. Renvoie true si une décharge vient de finir. */
export function applyDeload(c: Ctx, session: Pick<Session, 'deload'>): boolean {
  if (!session.deload) return false;
  const dl = c.settings.deload;
  if (dl) {
    dl.left--;
    if (dl.left <= 0) { c.settings.deload = null; c.settings.lastDeloadAt = c.now; return true; }
    return false;
  }
  c.settings.lastDeloadAt = c.now;
  return false;
}

export interface Processed { prs: NonNullable<Session['prs']>; deloadEnded: boolean; coach: number }

/**
 * Enregistre une séance terminée (de l'app ou de la montre) :
 * records, ajout à l'historique, compteur de décharge, plateaux.
 * Modifie c.sessions, c.settings et c.program.
 */
export function processSession(c: Ctx, session: Session): Processed {
  const prs = sessionPRs(c, session.entries);
  session.prs = prs;
  c.sessions.push(session);
  c.rirBias = undefined; // une séance de calibration peut changer le biais
  c.sessions.sort((a, b) => a.date - b.date);
  const deloadEnded = applyDeload(c, session);
  const coach = autoAdjustPlateaus(c);
  return { prs, deloadEnded, coach };
}

/* ---------------- Prochaine séance ---------------- */

/** Séance suggérée : celle qui suit la dernière faite. */
export function nextDay(c: Ctx): Day | null {
  const days = c.program.days;
  if (!days.length) return null;
  const last = c.sessions[c.sessions.length - 1];
  if (!last) return days[0];
  const i = days.findIndex((d) => d.id === last.dayId);
  return days[(i + 1) % days.length] || days[0];
}

/** Vrai si la prochaine séance est une séance de décharge. */
export const deloadNow = (c: Ctx): boolean => !!(c.settings.deload && c.settings.deload.left > 0) || cycleDeloadWeek(c);
