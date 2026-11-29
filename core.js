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
  if (science() && h.length >= 4) {
    const tr = exerciseTrend(withOffset(h, off), targetRir(ex, state.settings));
    if (tr && tr.plateauWeeks) {
      t = { ...t, plateau: tr.plateauWeeks,
        why: `${t.why} ⚠️ Pas de record depuis ${tr.plateauWeeks} semaines : si ça continue, change de variante ou de fourchette de reps pour relancer la progression.` };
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

const KIND_LABEL = { start: 'Nouveau', up: '↑ Charge', reps: '+ reps', retry: 'Consolide', down: '↓ Charge', deload: '🧘 Décharge', max: 'Top' };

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
  if (!r) return `< barre (${fmt(state.settings.barWeight)} kg)`;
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
  save();
  ui.view = 'today';
  ui.budget = null;
  render();
  window.scrollTo(0, 0);
  if (fit && fit.removed) toast(`⏱ Séance ajustée à ~${fit.minutes} min : ${fit.removed} série${fit.removed > 1 ? 's' : ''} d'isolation/accessoires en moins`);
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
  let scrollTo = null;
  if (s.done) {
    const best = bestBefore(e.name);
    const off = bwOffset(findEx(e.exId));
    const v = e1rm(s.weight + off, s.reps);
    const sessionBest = Math.max(0, ...e.sets.filter((x, i) => x.done && i !== si).map((x) => e1rm(x.weight + off, x.reps)));
    if (best > 0 && v > best && v > sessionBest) toast(`🏆 Nouveau record sur ${e.name} ! (1RM est. ${fmt(Math.round(v * 10) / 10)} kg)`);

    // Ajustement en direct (mode science, RIR noté, séries restantes)
    if (science() && !a.deload && e.sets.some((x, i) => i > si && !x.done)) {
      e.suggest = liveAdjust(findEx(e.exId), s, s.target, state.settings, off);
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
      sets: e.sets.filter((s) => s.done).map(({ weight, reps, rir }) => (Number.isFinite(rir) ? { weight, reps, rir } : { weight, reps })) }))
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

