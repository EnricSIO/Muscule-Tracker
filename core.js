'use strict';

/* ============================================================
   Muscu Log — cœur de l'app : état, progression, séance, minuteur.
   - Données en local (offline-first) + synchro Supabase (sync.js)
   - Recommandations "science-based" (science.js) ou classiques
   Fichiers : core.js (logique) → views.js (écrans) → app.js (événements)
   ============================================================ */

const STORAGE_KEY = 'muscu.v1';
const TIMER_KEY = 'muscu.timer';

const uid = () => Math.random().toString(36).slice(2, 10);
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => (Math.round(n * 100) / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const num = (v, d = 0) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : d; };
const norm = (s) => String(s || '').trim().toLowerCase();
const DAY = 86400000;
const WEEK = 7 * DAY;

const DEFAULT_SETTINGS = {
  engine: 'science',        // 'science' | 'classic'
  goal: 'hypertrophy',      // 'hypertrophy' | 'strength'
  daysPerWeek: 3,
  logRir: true,
  barWeight: 20,
  plates: [25, 20, 15, 10, 5, 2.5, 1.25],
  rest: 120,                // repos par défaut (mode classique)
  deloadAfter: 2,
  deloadPct: 10,
  sound: true,
  deload: null,             // { left: nb de séances restantes }
  lastDeloadAt: 0,
  deloadSnooze: 0,
  goals: [],                // [{ id, name, target }] objectifs de 1RM estimé
  bodyWeight: null,         // kg — pour les exercices lestés (tractions, dips, pompes)
  volumeTarget: 'optimal',  // 'efficient' | 'optimal' | 'high'
  failureMode: 'off',       // dernière série à l'échec : 'off' | 'isolation' | 'all'
  autoCalib: true,          // calibration du RIR toutes les ~2 semaines
  rirBiasResetAt: 0,
  coachLog: [],             // changements faits automatiquement par l'app (plateaux, douleurs…)
};

function newExercise(name, sets, repMin, repMax, increment, startWeight, extra = {}) {
  const inf = inferExercise(name);
  const bwf = inferBodyweight(name);
  return { id: uid(), name, sets, repMin, repMax, increment, startWeight, rest: null, rir: null, note: '',
    muscles: inf?.muscles || [], type: inf?.type || 'compound', autoMuscles: true, superset: false,
    bw: bwf > 0, bwFactor: bwf || 1, ...extra };
}
function defaultProgram() {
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

/** Complète les exercices créés avec une ancienne version (muscles, type, superset…). */
function migrateProgram(program, isLibrary = false) {
  program.id = program.id || uid();
  program.name = program.name || 'Mon programme';
  if (!isLibrary) {
    program.library = Array.isArray(program.library) ? program.library : [];
    program.library.forEach((p) => { delete p.library; migrateProgram(p, true); });
  }
  program.days = Array.isArray(program.days) ? program.days : [];
  for (const d of program.days) {
    d.exercises = Array.isArray(d.exercises) ? d.exercises : [];
    for (const ex of d.exercises) {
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
      if (ex.bw === undefined) { const f = inferBodyweight(ex.name); ex.bw = f > 0; ex.bwFactor = f || 1; }
    }
  }
  return program;
}

/* ---------------- State ---------------- */

let state = load();
const ui = {
  view: 'today', histTab: 'sessions', exName: null, summaryId: null, calcWeight: '',
  authMode: 'login', authBusy: false, recovery: false, why: new Set(), openEx: new Set(), budget: null, goalForm: false,
};

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (s && s.program) return migrate(s);
  } catch (e) { /* ignore */ }
  return { program: defaultProgram(), sessions: [], active: null, settings: { ...DEFAULT_SETTINGS } };
}
function migrate(s) {
  s.settings = { ...DEFAULT_SETTINGS, ...(s.settings || {}) };
  s.sessions = Array.isArray(s.sessions) ? s.sessions : [];
  migrateProgram(s.program);
  s.active = s.active || null;
  return s;
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch (e) { toast('⚠️ Impossible de sauvegarder sur cet appareil'); }
}
const science = () => state.settings.engine !== 'classic';

/* ---------------- Lookups ---------------- */

function findEx(exId) {
  for (const d of state.program.days) for (const e of d.exercises) if (e.id === exId) return e;
  return null;
}
/** Exercice d'une entrée de séance : celui du programme, ou celui choisi en remplacement pendant la séance. */
function exOfEntry(e) { return findEx(e.exId) || e.exDef || findExByName(e.name); }
function findDay(dayId) { return state.program.days.find((d) => d.id === dayId) || null; }

/**
 * Entrées passées d'un exercice (plus récente d'abord).
 * Si l'exercice n'a jamais été fait sous cet identifiant (nouveau programme),
 * on reprend l'historique d'un exercice du même nom : la progression continue.
 */
function exHistory(ref, { includeDeload = true } = {}) {
  const id = typeof ref === 'string' ? ref : ref.id;
  const ex = typeof ref === 'string' ? findEx(ref) : ref;
  const collect = (match) => {
    const out = [];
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
const topWeight = (entry) => Math.max(...entry.sets.map((s) => s.weight));
const e1rm = (w, r) => (w > 0 && r > 0 ? w * (1 + r / 30) : 0);
/** Part du poids du corps à ajouter à la charge (exercices lestés). */
function bwOffset(ex) {
  const bw = state.settings.bodyWeight;
  return ex && ex.bw && bw > 0 ? bw * (ex.bwFactor || 1) : 0;
}
function findExByName(name) {
  for (const d of state.program.days) for (const e of d.exercises) if (norm(e.name) === norm(name)) return e;
  return null;
}
const entryOffset = (entry) => bwOffset(findEx(entry.exId) || findExByName(entry.name));
/** Meilleur 1RM estimé d'une séance (Epley, poids du corps compris pour les exercices lestés). */
const entryBest = (entry) => { const off = entryOffset(entry); return Math.max(0, ...entry.sets.map((s) => e1rm(s.weight + off, s.reps))); };
const volume = (entries) => entries.reduce((a, e) => a + e.sets.reduce((b, s) => b + s.weight * s.reps, 0), 0);

function roundTo(x, step) {
  const st = step > 0 ? step : 2.5;
  return Math.round(x / st) * st;
}
function restFor(ex) {
  if (!ex) return state.settings.rest;
  return restAfter(ex, science() ? undefined : state.settings.rest);
}
const restFallback = () => (science() ? undefined : state.settings.rest);

/** Facteur de calibration : durée réelle / durée estimée sur les dernières séances de ce jour. */
function durationFactor(day) {
  const ratios = [];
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
function dayMinutes(day) {
  return Math.round(estimateMinutes(day.exercises, restFallback()) * durationFactor(day));
}

/* ---------------- Progression ---------------- */

/** Mode classique : double progression avec incrément fixe et deload après N échecs. */
function classicTarget(ex, h) {
  const n = Math.max(1, ex.sets | 0);
  const fill = (r) => Array(n).fill(r);
  const refs = ['helms2016'];
  if (!h.length) {
    return { weight: ex.startWeight || 0, reps: fill(ex.repMin), kind: 'start', refs,
      msg: `Première fois : vise ${ex.repMin}–${ex.repMax} reps propres et ajuste la charge.`,
      why: 'Sans historique, on part de la charge de départ du programme.' };
  }
  const last = h[0].entry;
  const w = topWeight(last);
  const work = last.sets.filter((s) => s.weight === w);
  const failedAt = (entry) => {
    const tw = topWeight(entry);
    const ws = entry.sets.filter((s) => s.weight === tw);
    return ws.length < n || ws.some((s) => s.reps < ex.repMin);
  };
  const why = `Double progression : +1 rep par série jusqu'à ${ex.repMax}, puis +${fmt(ex.increment)} kg et retour à ${ex.repMin} reps.`;

  if (work.length >= n && work.every((s) => s.reps >= ex.repMax)) {
    if (!(ex.increment > 0)) {
      return { weight: w, reps: fill(ex.repMax), kind: 'max', why, refs,
        msg: 'Haut de fourchette atteint 💪 Ajoute du lest ou monte la fourchette de reps.' };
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

function computeTarget(ex) {
  const h = exHistory(ex, { includeDeload: false });
  const off = bwOffset(ex);
  let t = science() ? scienceTarget(ex, h, state.settings, off) : classicTarget(ex, h);
  if (t.kind === 'start' && ex.autoFrom) {
    t = { ...t, msg: `Nouvelle variante (remplace ${ex.autoFrom}) : charge de départ estimée prudemment, ajuste si besoin.`,
      why: `L'app a remplacé ${ex.autoFrom} après un plateau. La charge de départ correspond à ~80 % de ton niveau sur l'ancien exercice ; le RIR que tu noteras la recalibrera dès la séance suivante.` };
  }
  if (science() && h.length >= 4) {
    const tr = exerciseTrend(withOffset(h, off), targetRir(ex, state.settings));
    if (tr && tr.plateauWeeks) {
      t = { ...t, plateau: tr.plateauWeeks,
        why: `${t.why} ⚠️ Pas de record depuis ${tr.plateauWeeks} semaines : si ça continue, change de variante ou de fourchette de reps pour relancer la progression.` };
    }
  }
  // Reprise après une pause sur cet exercice : la force se maintient ~3 semaines, puis baisse progressivement
  if (h.length && t.weight + off > 0 && t.kind !== 'start') {
    const gapDays = (Date.now() - h[0].session.date) / DAY;
    const f = gapDays >= 56 ? 0.85 : gapDays >= 28 ? 0.9 : gapDays >= 14 ? 0.95 : 1;
    if (f < 1) {
      const w = Math.max(0, roundTo((t.weight + off) * f - off, ex.increment || 2.5));
      const weeks = Math.floor(gapDays / 7);
      t = { ...t, weight: w, reps: Array(t.reps.length).fill(ex.repMin), kind: 'down',
        msg: `Reprise après ${weeks} semaine${weeks > 1 ? 's' : ''} sans cet exercice : −${Math.round((1 - f) * 100)} % pour repartir en douceur.`,
        why: 'Jusqu\'à environ 3 semaines d\'arrêt, la force se maintient bien ; au-delà, elle baisse progressivement. On reprend un peu plus léger, et le RIR que tu noteras recalibre la charge dès la séance suivante (la force revient vite).',
        refs: ['bosquet2013'] };
    }
  }
  const dl = state.settings.deload;
  if (dl && dl.left > 0) {
    const n = Math.max(1, Math.ceil(t.reps.length / 2));
    const w = t.weight > 0 ? Math.max(0, roundTo((t.weight + off) * 0.9 - off, ex.increment || 2.5)) : t.weight;
    const rir = (Number.isFinite(t.rir) ? t.rir : 2) + 2;
    t = { ...t, weight: w, reps: t.reps.slice(0, n), rir, kind: 'deload',
      msg: `Décharge : ${n} série${n > 1 ? 's' : ''}, −10 % de charge, garde ~${rir} reps en réserve.`,
      why: 'Baisser temporairement le volume (environ la moitié des séries) et l\'intensité dissipe la fatigue accumulée. La progression reprend ensuite là où elle s\'était arrêtée ; les séances de décharge ne sont pas prises en compte dans les calculs.',
      refs: ['bell2023'] };
  }
  return t;
}

const KIND_LABEL = { reset: '↻ Relance', start: 'Nouveau', up: '↑ Charge', reps: '+ reps', retry: 'Consolide', down: '↓ Charge', deload: '🧘 Décharge', max: 'Top' };

function repsLabel(reps) {
  return reps.every((r) => r === reps[0]) ? `${reps.length}×${reps[0]}` : reps.join('/');
}
function weightLabel(w, ex) {
  if (ex && ex.bw) return w > 0 ? `PDC + ${fmt(w)} kg` : 'PDC';
  if (w > 0) return `${fmt(w)} kg`;
  return ex && ex.increment > 0 ? 'charge ?' : 'PDC';
}
function setsLabel(sets) {
  const ws = [...new Set(sets.map((s) => s.weight))];
  let out = ws.length === 1
    ? `${weightLabel(ws[0])} · ${sets.map((s) => s.reps).join('/')}`
    : sets.map((s) => `${fmt(s.weight)}×${s.reps}`).join(', ');
  if (sets.some((s) => Number.isFinite(s.rir))) out += ` · RIR ${sets.map((s) => (Number.isFinite(s.rir) ? s.rir : '–')).join('/')}`;
  return out;
}
const refShort = (k) => { const r = REFS[k] || ''; const m = r.match(/^.*?\(\d{4}\)/); return m ? m[0] : r; };
function whyHtml(t) {
  return `<div class="why">${esc(t.why || '')}${t.refs && t.refs.length
    ? `<div class="refs">📚 ${t.refs.map((k) => esc(refShort(k))).join(' · ')} <button class="link small" data-a="nav" data-v="science">En savoir plus</button></div>` : ''}</div>`;
}
const mmssRest = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`);

/* ---------------- Échec & calibration du RIR ---------------- */

function calibrationSamples() {
  const from = state.settings.rirBiasResetAt || 0;
  const out = [];
  for (let i = state.sessions.length - 1; i >= 0 && out.length < 12; i--) {
    const s = state.sessions[i];
    if (s.date < from) break;
    for (const e of s.entries) for (const set of e.sets) {
      if (set.fail && Number.isFinite(set.est) && Number.isFinite(set.at)) out.push({ ...set, t: s.date, name: e.name });
    }
  }
  return out;
}
/** Biais de RIR personnel, appliqué à tous les calculs du moteur. */
function rirBiasInfo() {
  const samples = calibrationSamples();
  const info = computeRirBias(samples);
  return { ...info, last: samples[0]?.t || 0 };
}
function refreshRirBias() { setRirBias(science() ? rirBiasInfo().bias : 0); }
function calibrationDue() {
  const st = state.settings;
  if (!science() || !st.autoCalib || !st.logRir) return false;
  return Date.now() - (rirBiasInfo().last || 0) > 14 * DAY;
}

/* ---------------- Coach automatique : plateaux ---------------- */

function coachLog(entry) {
  const log = state.settings.coachLog || [];
  state.settings.coachLog = [{ id: uid(), t: Date.now(), seen: false, ...entry }, ...log].slice(0, 30);
}

/** Nouvelle fourchette de reps pour relancer un exercice qui stagne. */
function rangeForPlateau(ex) {
  const [a, b] = [ex.repMin, ex.repMax];
  let r;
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
function swapForPlateau(day, i, h, off, q) {
  const ex = day.exercises[i];
  const equipment = state.program.meta?.equipment || 'gym';
  const alts = alternativesFor(ex, { equipment }, day.exercises);
  const alt = alts.find((x) => x.sameMove) || alts[0];
  if (!alt) return null;
  const nx = swapExercise(ex, { goal: state.settings.goal }, alt.def, alt.slot);
  if (ex.baseRange && exerciseType(nx) === exerciseType(ex)) { nx.repMin = ex.baseRange[0]; nx.repMax = ex.baseRange[1]; }
  delete nx.baseRange; delete nx.rangeChangedAt;
  const e1 = smoothedE1(withOffset(h, off), q) * 0.8; // prudence : un nouvel exercice ne transfère pas 100 % de la force
  nx.startWeight = Math.max(0, roundTo(sci.loadFor(e1, nx.repMin, q) - bwOffset(nx), nx.increment || 2.5));
  nx.autoFrom = ex.name;
  day.exercises[i] = nx;
  return { kind: 'swap', text: `${ex.name} → ${nx.name} (${nx.repMin}–${nx.repMax} reps, départ ~${fmt(nx.startWeight)} kg${nx.bw ? ' de lest' : ''}).`,
    why: `Plateau persistant malgré le changement de fourchette : une variante du même mouvement sollicite le muscle autrement. Charge de départ estimée prudemment (80 % de ton 1RM sur ${ex.name}).`,
    refs: ['kassiano2022'] };
}

/** Détecte les plateaux et ajuste le programme tout seul (mode science). Renvoie le nombre de changements. */
function autoAdjustPlateaus() {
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
      const prev = JSON.parse(JSON.stringify(ex));
      const stage = ex.autoStage || 0;
      const change = (stage % 2 === 1 && swapForPlateau(d, i, h, off, q)) || rangeForPlateau(ex);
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
function undoCoach(id) {
  const entry = (state.settings.coachLog || []).find((x) => x.id === id);
  if (!entry || !entry.prev) return false;
  for (const d of state.program.days) {
    const i = d.exercises.findIndex((e) => e.id === entry.newId);
    if (i >= 0) {
      const back = { ...entry.prev, autoAt: Date.now() };
      d.exercises[i] = back;
      entry.seen = true; entry.undone = true;
      programChanged();
      return true;
    }
  }
  return false;
}

/* ---------------- Supersets ---------------- */

/** Identifiant de groupe pour chaque exercice (les exercices liés au suivant partagent le même). */
function groupIds(exs) {
  let g = 0;
  return exs.map((ex, i) => { const id = g; if (!(ex.superset && i < exs.length - 1)) g++; return id; });
}
function groupLabels(exs) {
  const ids = groupIds(exs);
  return ids.map((id, i) => {
    const size = ids.filter((x) => x === id).length;
    const letter = String.fromCharCode(65 + id);
    return size > 1 ? `${letter}${ids.slice(0, i + 1).filter((x) => x === id).length}` : letter;
  });
}

/* ---------------- Outils : disques & échauffement ---------------- */

function platesFor(total) {
  const bar = state.settings.barWeight;
  let side = (total - bar) / 2;
  if (side < 0) return null;
  const out = [];
  const plates = [...state.settings.plates].sort((a, b) => b - a);
  for (const p of plates) {
    while (side >= p - 1e-9) { out.push(p); side -= p; }
  }
  return { plates: out, rest: Math.round(side * 100) / 100 };
}
function platesLabel(total) {
  if (!(total > 0)) return '';
  const r = platesFor(total);
  if (!r) return ''; // charge inférieure à la barre : haltères / machine
  if (!r.plates.length && !r.rest) return 'Barre seule';
  return `Par côté : ${r.plates.map(fmt).join(' + ') || '—'}${r.rest ? ` (+${fmt(r.rest)} manquant)` : ''}`;
}
function warmupSets(weight, step) {
  const bar = state.settings.barWeight;
  if (!(weight > bar + 5)) return [];
  const raw = [[bar, 10], [weight * 0.5, 5], [weight * 0.7, 3], [weight * 0.85, 1]];
  const out = [];
  for (const [w, r] of raw) {
    const rw = Math.max(bar, roundTo(w, step || 2.5));
    if (rw < weight && !out.some((x) => x[0] === rw)) out.push([rw, r]);
  }
  return out;
}

/* ---------------- Séance en cours ---------------- */

function startSession(dayId, budget = null) {
  const day = findDay(dayId);
  if (!day) return;
  if (!day.exercises.length) { toast('Cette séance n\'a aucun exercice'); return; }
  const gids = groupIds(day.exercises);
  const labels = groupLabels(day.exercises);
  const fit = budget ? fitToTime(day.exercises, budget, restFallback(), durationFactor(day)) : null;
  state.active = {
    id: uid(), dayId, dayName: day.name, start: Date.now(), notes: '',
    deload: !!(state.settings.deload && state.settings.deload.left > 0),
    budget: fit && fit.removed ? { minutes: budget, removed: fit.removed } : null,
    entries: day.exercises.map((ex, i) => {
      let t = computeTarget(ex);
      if (fit && fit.sets[i] < t.reps.length) t = { ...t, reps: t.reps.slice(0, fit.sets[i]) };
      const inGroup = gids.filter((g) => g === gids[i]).length > 1;
      return { exId: ex.id, name: ex.name, note: ex.note || '', label: labels[i], group: inGroup ? `g${gids[i]}` : null,
        rest: restFor(ex), target: t, showWarmup: false, showWhy: false, suggest: null,
        sets: t.reps.map((r) => ({ weight: t.weight, reps: r, target: r, rir: null, done: false })) };
    }),
  };
  // Dernière série à l'échec (réglage), ou calibration du RIR toutes les ~2 semaines
  const a = state.active;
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
  save();
  ui.view = 'today';
  ui.budget = null;
  render();
  window.scrollTo(0, 0);
  if (fit && fit.removed) toast(`⏱ Séance ajustée à ~${fit.minutes} min : ${fit.removed} série${fit.removed > 1 ? 's' : ''} d'isolation/accessoires en moins`);
}

/* ----- Remplacement en séance (machine occupée, douleur…) ----- */

function sessionAlternatives(ei) {
  const a = state.active;
  const e = a.entries[ei];
  const base = exOfEntry(e) || { name: e.name, muscles: inferExercise(e.name)?.muscles || [] };
  const others = a.entries.filter((x, i) => i !== ei).map((x) => ({ name: x.name }));
  return alternativesFor(base, { equipment: state.program.meta?.equipment || 'gym' }, [...others, { name: e.name }]);
}

/**
 * Remplace l'exercice ei de la séance en cours.
 * reason : 'busy' (machine occupée), 'pain' (douleur), 'other'.
 * Douleur : notée sur l'exercice du programme ; 2 fois en 60 jours → remplacement définitif dans le programme.
 */
function swapInSession(ei, def, slot, customName, reason) {
  const a = state.active;
  const e = a.entries[ei];
  const base = exOfEntry(e) || { id: e.exId, name: e.name, sets: e.sets.length, repMin: e.target.reps[0], repMax: e.target.reps[0] + 4, rest: e.rest, type: 'compound', muscles: [] };
  let nx = swapExercise(base, { goal: state.settings.goal }, def, def ? slot : customName);
  const inProgram = findExByName(nx.name);
  if (inProgram) nx = inProgram; // déjà dans le programme : on garde son historique et ses réglages
  const t = computeTarget(nx);
  const done = e.sets.filter((x) => x.done);
  const remaining = Math.max(1, e.sets.length - done.length);
  const entry = { exId: nx.id, exDef: inProgram ? undefined : nx, name: nx.name, note: nx.note || '', label: e.label, group: e.group,
    rest: e.group ? e.rest : restFor(nx), target: t, showWarmup: false, showWhy: false, suggest: null, swappedFrom: e.name,
    sets: Array.from({ length: remaining }, (_, k) => { const r = t.reps[Math.min(k, t.reps.length - 1)] ?? nx.repMin; return { weight: t.weight, reps: r, target: r, rir: null, done: false }; }) };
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
        const prev = JSON.parse(JSON.stringify(progEx));
        const repl = def ? swapExercise(progEx, { goal: state.settings.goal }, def, slot) : swapExercise(progEx, { goal: state.settings.goal }, null, customName);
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
  save();
  return msg;
}

function markFailure(e) {
  const last = e.sets[e.sets.length - 1];
  if (!last) return;
  last.fail = true;
  last.at = last.target;
  last.est = null;
}

/** Prochaine série à faire après (ei, si), en respectant l'ordre des supersets. */
function upcoming(a, ei, si) {
  const E = a.entries;
  const e = E[ei];
  const firstUndone = (x) => x.sets.findIndex((s) => !s.done);
  if (e.group) {
    const members = E.map((_, i) => i).filter((i) => E[i].group === e.group);
    const nxt = members.find((i) => i > ei && E[i].sets[si] && !E[i].sets[si].done);
    if (nxt !== undefined) return { ei: nxt, si };
    let best = null;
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

function bestBefore(name) {
  let best = 0;
  for (const s of state.sessions) for (const e of s.entries) if (norm(e.name) === norm(name)) best = Math.max(best, entryBest(e));
  return best;
}

function toggleSet(ei, si) {
  const a = state.active;
  const e = a.entries[ei];
  const s = e.sets[si];
  s.done = !s.done;
  e.suggest = null;
  if (s.fail && s.done) s.rir = 0;
  let scrollTo = null;
  if (s.done) {
    const best = bestBefore(e.name);
    const off = bwOffset(exOfEntry(e));
    const v = e1rm(s.weight + off, s.reps);
    const sessionBest = Math.max(0, ...e.sets.filter((x, i) => x.done && i !== si).map((x) => e1rm(x.weight + off, x.reps)));
    if (best > 0 && v > best && v > sessionBest) toast(`🏆 Nouveau record sur ${e.name} ! (1RM est. ${fmt(Math.round(v * 10) / 10)} kg)`);

    // Ajustement en direct (mode science, RIR noté, séries restantes)
    if (science() && !a.deload && e.sets.some((x, i) => i > si && !x.done)) {
      e.suggest = liveAdjust(exOfEntry(e), s, s.target, state.settings, off);
    }

    const up = upcoming(a, ei, si);
    if (up) {
      const nx = a.entries[up.ei];
      const label = `${nx.label} ${nx.name} · série ${up.si + 1}`;
      if (e.rest > 0) startTimer(e.rest, label);
      else { stopTimer(); toast(`🔗 Enchaîne : ${label}`); }
      if (up.ei !== ei && (e.group || e.sets.every((x) => x.done))) scrollTo = up.ei;
    }
  }
  save();
  render();
  if (scrollTo !== null) document.getElementById(`ex-${scrollTo}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function finishSession() {
  const a = state.active;
  const entries = a.entries
    .map((e) => ({ exId: e.exId, name: e.name,
      sets: e.sets.filter((s) => s.done).map(({ weight, reps, rir, fail, est, at }) => {
        const o = Number.isFinite(rir) ? { weight, reps, rir } : { weight, reps };
        if (fail) { o.fail = true; o.rir = 0; if (Number.isFinite(est)) { o.est = est; o.at = at; } }
        return o;
      }) }))
    .filter((e) => e.sets.length);
  if (!entries.length) {
    if (confirm('Aucune série validée. Abandonner la séance ?')) cancelSession(true);
    return;
  }
  const notDone = a.entries.reduce((n, e) => n + e.sets.filter((s) => !s.done).length, 0);
  if (notDone && !confirm(`${notDone} série(s) non validée(s) seront ignorées. Terminer quand même ?`)) return;

  const prs = [];
  for (const e of entries) {
    const before = bestBefore(e.name);
    const now = entryBest(e);
    if (before > 0 && now > before) prs.push({ name: e.name, value: now, before });
  }
  const session = { id: a.id, dayId: a.dayId, dayName: a.dayName, date: a.start, end: Date.now(), notes: a.notes.trim(), entries, prs };
  if (a.deload) session.deload = true;
  state.sessions.push(session);
  state.active = null;
  if (a.deload && state.settings.deload) {
    state.settings.deload.left--;
    if (state.settings.deload.left <= 0) {
      state.settings.deload = null;
      state.settings.lastDeloadAt = Date.now();
      toast('Décharge terminée : la progression reprend 💪');
    }
    Sync.profileChanged();
  }
  stopTimer();
  save();
  Sync.sessionChanged(session.id);
  autoAdjustPlateaus();
  ui.view = 'summary';
  ui.summaryId = session.id;
  render();
  window.scrollTo(0, 0);
}

function cancelSession(force) {
  if (!force && !confirm('Abandonner la séance en cours ? Rien ne sera enregistré.')) return;
  state.active = null;
  stopTimer();
  save();
  render();
}

/* ---------------- Décharge ---------------- */

function deloadStatus() {
  const st = state.settings;
  if (!science() || (st.deload && st.deload.left > 0) || Date.now() < (st.deloadSnooze || 0)) return null;
  const trends = [];
  for (const d of state.program.days) for (const ex of d.exercises) {
    trends.push(exerciseTrend(withOffset(exHistory(ex.id, { includeDeload: false }), bwOffset(ex)), targetRir(ex, st)));
  }
  const first = state.sessions[0]?.date || Date.now();
  const since = Math.floor((Date.now() - Math.max(st.lastDeloadAt || 0, first)) / WEEK);
  return deloadAdvice(trends, since);
}
function startDeload() {
  state.settings.deload = { left: Math.max(2, state.program.days.filter((d) => d.exercises.length).length) };
  save(); Sync.profileChanged(); render();
  toast('Décharge activée pour tes prochaines séances');
}

/* ---------------- Minuteur de repos ---------------- */

let timer = (() => { try { return JSON.parse(localStorage.getItem(TIMER_KEY)) || null; } catch { return null; } })();
let timerFired = false;
let audioCtx = null;

function persistTimer() { try { timer ? localStorage.setItem(TIMER_KEY, JSON.stringify(timer)) : localStorage.removeItem(TIMER_KEY); } catch { /* ignore */ } }
function startTimer(sec, next = '') {
  timer = { end: Date.now() + sec * 1000, total: sec * 1000, next };
  timerFired = false;
  persistTimer();
  tick();
}
function stopTimer() { timer = null; persistTimer(); tick(); }
function addTimer(sec) {
  if (!timer) return;
  timer.end += sec * 1000;
  timer.total = Math.max(1000, timer.total + sec * 1000);
  if (timer.end > Date.now()) timerFired = false;
  persistTimer();
  tick();
}
function beep() {
  if (!state.settings.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach((t) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, audioCtx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.3, audioCtx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + t + 0.18);
      o.connect(g).connect(audioCtx.destination);
      o.start(audioCtx.currentTime + t);
      o.stop(audioCtx.currentTime + t + 0.2);
    });
  } catch { /* ignore */ }
}
const mmss = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function duration(ms) {
  const m = Math.round(ms / 60000);
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`;
}

function tick() {
  const el = $('#timer');
  if (!timer) { el.classList.add('hidden'); }
  else {
    const nx = $('#timer-next');
    if (nx) { nx.textContent = timer.next ? `Ensuite : ${timer.next}` : ''; nx.classList.toggle('hidden', !timer.next); }
    const left = timer.end - Date.now();
    el.classList.remove('hidden');
    if (left <= 0) {
      el.classList.add('over');
      $('#timer-t').textContent = `C'est reparti ! +${mmss(-left)}`;
      $('#timer-fill').style.width = '100%';
      if (!timerFired) {
        timerFired = true;
        beep();
        try { navigator.vibrate && navigator.vibrate([250, 120, 250]); } catch { /* ignore */ }
      }
      if (left < -90000) stopTimer();
    } else {
      el.classList.remove('over');
      $('#timer-t').textContent = mmss(left);
      $('#timer-fill').style.width = `${Math.min(100, (1 - left / timer.total) * 100)}%`;
    }
  }
  const el2 = $('#elapsed');
  if (el2 && state.active) el2.textContent = mmss(Date.now() - state.active.start);
}
setInterval(tick, 250);

/* ---------------- UI helpers ---------------- */

let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.add('hidden'), 3200);
}
const dateLabel = (ts, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(ts).toLocaleDateString('fr-FR', opts);
function startOfWeek(ts) {
  const d = new Date(ts); d.setHours(0, 0, 0, 0);
  const wd = (d.getDay() + 6) % 7; // lundi = 0
  return d.getTime() - wd * DAY;
}
function dayKey(ts) { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; }
function startOfDay(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }

function nextDay() {
  const days = state.program.days;
  if (!days.length) return null;
  const last = state.sessions[state.sessions.length - 1];
  if (!last) return days[0];
  const i = days.findIndex((d) => d.id === last.dayId);
  return days[(i + 1) % days.length] || days[0];
}

