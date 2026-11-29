'use strict';

/* ============================================================
   Muscu Log — suivi d'entraînement avec progression automatique
   Données stockées localement (localStorage) sur l'appareil.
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

const DEFAULT_SETTINGS = {
  barWeight: 20,
  plates: [25, 20, 15, 10, 5, 2.5, 1.25],
  rest: 120,
  deloadAfter: 2,
  deloadPct: 10,
  sound: true,
};

function defaultProgram() {
  const ex = (name, sets, repMin, repMax, increment, startWeight, rest = null) =>
    ({ id: uid(), name, sets, repMin, repMax, increment, startWeight, rest });
  return {
    days: [
      { id: uid(), name: 'Séance A', exercises: [
        ex('Squat', 3, 5, 8, 2.5, 40, 180),
        ex('Développé couché', 3, 6, 10, 2.5, 30, 150),
        ex('Rowing barre', 3, 8, 12, 2.5, 30),
        ex('Curl biceps', 2, 10, 15, 1, 10, 90),
      ] },
      { id: uid(), name: 'Séance B', exercises: [
        ex('Soulevé de terre', 3, 5, 8, 5, 50, 180),
        ex('Développé militaire', 3, 6, 10, 2.5, 20, 150),
        ex('Tractions', 3, 5, 10, 0, 0),
        ex('Extension triceps', 2, 10, 15, 1, 10, 90),
      ] },
    ],
  };
}

/* ---------------- State ---------------- */

let state = load();
const ui = { view: 'today', histTab: 'sessions', exName: null, summaryId: null, calcWeight: '', authMode: 'login', authBusy: false, recovery: false };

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
  s.program.days = Array.isArray(s.program.days) ? s.program.days : [];
  s.active = s.active || null;
  return s;
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch (e) { toast('⚠️ Impossible de sauvegarder sur cet appareil'); }
}

/* ---------------- Lookups ---------------- */

function findEx(exId) {
  for (const d of state.program.days) for (const e of d.exercises) if (e.id === exId) return e;
  return null;
}
function findDay(dayId) { return state.program.days.find((d) => d.id === dayId) || null; }

/** Entrées passées d'un exercice (plus récente d'abord). */
function exHistory(exId) {
  const out = [];
  for (let i = state.sessions.length - 1; i >= 0; i--) {
    const s = state.sessions[i];
    const e = s.entries.find((x) => x.exId === exId);
    if (e && e.sets.length) out.push({ session: s, entry: e });
  }
  return out;
}
const topWeight = (entry) => Math.max(...entry.sets.map((s) => s.weight));
const e1rm = (w, r) => (w > 0 && r > 0 ? w * (1 + r / 30) : 0);
const entryBest = (entry) => Math.max(0, ...entry.sets.map((s) => e1rm(s.weight, s.reps)));
const volume = (entries) => entries.reduce((a, e) => a + e.sets.reduce((b, s) => b + s.weight * s.reps, 0), 0);

function roundTo(x, step) {
  const st = step > 0 ? step : 2.5;
  return Math.round(x / st) * st;
}

/* ---------------- Progression (double progression) ----------------
   - Toutes les séries au haut de la fourchette  -> + incrément, retour au bas de la fourchette
   - Dans la fourchette                         -> même charge, +1 rep par série
   - Sous le bas de la fourchette               -> même charge (on retente)
   - N séances ratées d'affilée à la même charge -> deload de X %
------------------------------------------------------------------- */
function computeTarget(ex) {
  const n = Math.max(1, ex.sets | 0);
  const fill = (r) => Array(n).fill(r);
  const h = exHistory(ex.id);
  if (!h.length) {
    return { weight: ex.startWeight || 0, reps: fill(ex.repMin), kind: 'start',
      msg: `Première fois : vise ${ex.repMin}–${ex.repMax} reps propres et ajuste la charge.` };
  }
  const last = h[0].entry;
  const w = topWeight(last);
  const work = last.sets.filter((s) => s.weight === w);
  const failedAt = (entry) => {
    const tw = topWeight(entry);
    const ws = entry.sets.filter((s) => s.weight === tw);
    return ws.length < n || ws.some((s) => s.reps < ex.repMin);
  };

  if (work.length >= n && work.every((s) => s.reps >= ex.repMax)) {
    if (!(ex.increment > 0)) {
      return { weight: w, reps: fill(ex.repMax), kind: 'max',
        msg: `Haut de fourchette atteint 💪 Ajoute du lest ou monte la fourchette de reps.` };
    }
    return { weight: w + ex.increment, reps: fill(ex.repMin), kind: 'up',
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
      return { weight: nw, reps: fill(ex.repMin), kind: 'deload',
        msg: `${fails} séances sous ${ex.repMin} reps → deload −${pct} %, on repart plus fort.` };
    }
    return { weight: w,
      reps: Array.from({ length: n }, (_, i) => Math.min(ex.repMax, Math.max(ex.repMin, work[i]?.reps ?? ex.repMin))),
      kind: 'retry',
      msg: `Pas encore ${ex.repMin} reps partout → même charge, on retente.` };
  }

  return { weight: w,
    reps: Array.from({ length: n }, (_, i) => Math.min(ex.repMax, (work[i]?.reps ?? ex.repMin) + 1)),
    kind: 'reps', msg: 'Même charge, +1 rep par série.' };
}

const KIND_LABEL = { start: 'Nouveau', up: '↑ Charge', reps: '+1 rep', retry: 'Retente', deload: 'Deload', max: 'Top' };

function repsLabel(reps) {
  return reps.every((r) => r === reps[0]) ? `${reps.length}×${reps[0]}` : reps.join('/');
}
function weightLabel(w) { return w > 0 ? `${fmt(w)} kg` : 'PDC'; }
function setsLabel(sets) {
  const ws = [...new Set(sets.map((s) => s.weight))];
  if (ws.length === 1) return `${weightLabel(ws[0])} · ${sets.map((s) => s.reps).join('/')}`;
  return sets.map((s) => `${fmt(s.weight)}×${s.reps}`).join(', ');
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

function startSession(dayId) {
  const day = findDay(dayId);
  if (!day) return;
  if (!day.exercises.length) { toast('Cette séance n\'a aucun exercice'); return; }
  state.active = {
    id: uid(), dayId, dayName: day.name, start: Date.now(), notes: '',
    entries: day.exercises.map((ex) => {
      const t = computeTarget(ex);
      return { exId: ex.id, name: ex.name, target: t, showWarmup: false,
        sets: t.reps.map((r) => ({ weight: t.weight, reps: r, target: r, done: false })) };
    }),
  };
  save();
  ui.view = 'today';
  render();
  window.scrollTo(0, 0);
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
  if (s.done) {
    const best = bestBefore(e.name);
    const v = e1rm(s.weight, s.reps);
    const sessionBest = Math.max(0, ...e.sets.filter((x, i) => x.done && i !== si).map((x) => e1rm(x.weight, x.reps)));
    if (best > 0 && v > best && v > sessionBest) toast(`🏆 Nouveau record sur ${e.name} ! (1RM est. ${fmt(Math.round(v * 10) / 10)} kg)`);
    const ex = findEx(e.exId);
    // Pas de repos après la toute dernière série de la séance
    if (!a.entries.every((x) => x.sets.every((y) => y.done))) {
      startTimer((ex && ex.rest) || state.settings.rest);
    }
  }
  save();
  render();
}

function finishSession() {
  const a = state.active;
  const entries = a.entries
    .map((e) => ({ exId: e.exId, name: e.name, sets: e.sets.filter((s) => s.done).map(({ weight, reps }) => ({ weight, reps })) }))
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
  state.sessions.push(session);
  state.active = null;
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

/* ---------------- Minuteur de repos ---------------- */

let timer = (() => { try { return JSON.parse(localStorage.getItem(TIMER_KEY)) || null; } catch { return null; } })();
let timerFired = false;
let audioCtx = null;

function persistTimer() { try { timer ? localStorage.setItem(TIMER_KEY, JSON.stringify(timer)) : localStorage.removeItem(TIMER_KEY); } catch { /* ignore */ } }
function startTimer(sec) {
  timer = { end: Date.now() + sec * 1000, total: sec * 1000 };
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

function nextDay() {
  const days = state.program.days;
  if (!days.length) return null;
  const last = state.sessions[state.sessions.length - 1];
  if (!last) return days[0];
  const i = days.findIndex((d) => d.id === last.dayId);
  return days[(i + 1) % days.length] || days[0];
}

/* ---------------- Vues ---------------- */

function viewToday() {
  if (state.active) return viewActive();
  const nd = nextDay();
  if (!nd) return `<div class="empty">Aucune séance dans ton programme.<br><br><button class="btn primary" data-a="nav" data-v="program">Créer mon programme</button></div>`;
  const weekCount = state.sessions.filter((s) => s.date >= startOfWeek(Date.now())).length;
  const last = state.sessions[state.sessions.length - 1];
  const others = state.program.days.filter((d) => d.id !== nd.id);
  return `
    <div class="row between"><span class="muted small">${dateLabel(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
      <span class="muted small">${weekCount} séance${weekCount > 1 ? 's' : ''} cette semaine</span></div>
    ${Sync.user ? `<div class="muted small" data-sync-status>${esc(Sync.statusLabel())}</div>` : ''}
    ${Sync.enabled && !Sync.user && !localStorage.getItem('muscu.nudge') ? `
      <div class="card nudge" style="margin-top:10px">
        <b>☁️ Sauvegarde tes séances en ligne</b>
        <p class="muted small" style="margin:4px 0 8px">Crée un compte pour ne jamais perdre ton historique et le retrouver sur tous tes appareils.</p>
        <div class="row gap"><button class="btn sm primary" data-a="nav" data-v="more">Créer un compte</button>
          <button class="link" data-a="nudge-off">Plus tard</button></div>
      </div>` : ''}
    <section class="card" style="margin-top:10px">
      <div class="muted small">Prochaine séance</div>
      <h1>${esc(nd.name)}</h1>
      <ul class="preview">
        ${nd.exercises.map((ex) => {
          const t = computeTarget(ex);
          return `<li><span>${esc(ex.name)}</span><span class="tgt">${weightLabel(t.weight)} · ${repsLabel(t.reps)}</span>
            <span class="badge ${t.kind}">${KIND_LABEL[t.kind]}</span></li>`;
        }).join('') || '<li class="muted">Aucun exercice</li>'}
      </ul>
      <button class="btn primary big" data-a="start" data-id="${nd.id}">Démarrer la séance</button>
    </section>
    ${others.length ? `<h3>Ou faire une autre séance</h3>
      <div class="chips">${others.map((d) => `<button class="chip" data-a="start" data-id="${d.id}">${esc(d.name)}</button>`).join('')}</div>` : ''}
    ${last ? `<h3>Dernière séance</h3>
      <button class="list-btn" data-a="open-summary" data-id="${last.id}"><span>${esc(last.dayName)}</span><span class="muted">${dateLabel(last.date)}${daysAgo(last.date)}</span></button>` : ''}
  `;
}
function daysAgo(ts) {
  const d = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / DAY);
  return d === 0 ? " · aujourd'hui" : d === 1 ? ' · hier' : ` · il y a ${d} j`;
}
function startOfDay(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }

function lastLabel(exId) {
  const h = exHistory(exId)[0];
  return h ? `Dernière fois : ${setsLabel(h.entry.sets)}` : 'Jamais fait';
}

function viewActive() {
  const a = state.active;
  return `
    <div class="session-head"><div><div class="muted small">Séance en cours</div><h1>${esc(a.dayName)}</h1></div>
      <div class="elapsed" id="elapsed">${mmss(Date.now() - a.start)}</div></div>
    ${a.entries.map(entryCard).join('')}
    <div class="card"><label class="lbl" for="notes">Notes de séance</label>
      <textarea id="notes" data-note rows="3" placeholder="Sensations, sommeil, douleur…">${esc(a.notes)}</textarea></div>
    <div class="row gap"><button class="btn ghost danger" data-a="cancel">Abandonner</button>
      <button class="btn primary grow" data-a="finish">Terminer la séance</button></div>`;
}

function entryCard(e, ei) {
  const ex = findEx(e.exId);
  const t = e.target;
  const done = e.sets.filter((s) => s.done).length;
  const w = e.sets[0]?.weight || 0;
  const step = ex?.increment || 2.5;
  const wu = warmupSets(w, step);
  return `
  <section class="card ex ${done === e.sets.length ? 'complete' : ''}">
    <div class="ex-head"><h2>${esc(e.name)}</h2><span class="muted small num">${done}/${e.sets.length} ${done === e.sets.length ? '✅' : ''}</span></div>
    <div class="hint ${t.kind}">${esc(t.msg)}</div>
    <div class="muted small">${ex ? `Fourchette ${ex.repMin}–${ex.repMax} reps · ` : ''}${esc(lastLabel(e.exId))}</div>
    <div class="tools">
      ${wu.length ? `<button class="link" data-a="warmup" data-ei="${ei}">${e.showWarmup ? 'Masquer' : 'Échauffement'}</button>` : ''}
      <span class="plates">${esc(platesLabel(w))}</span>
    </div>
    ${e.showWarmup && wu.length ? `<div class="warmup">${wu.map(([ww, r]) => `<div><span>${fmt(ww)} kg × ${r}</span><span class="muted">${esc(platesLabel(ww))}</span></div>`).join('')}</div>` : ''}
    <div class="sets">
      <div class="set-row head"><span></span><span>kg</span><span>reps</span><span></span></div>
      ${e.sets.map((s, si) => `
        <div class="set-row ${s.done ? 'done' : ''} ${ex && s.done && s.reps < ex.repMin ? 'under' : ''}">
          <span class="n">${si + 1}</span>
          <input inputmode="decimal" enterkeyhint="next" aria-label="Charge série ${si + 1}" data-set="${ei}:${si}" data-f="weight" value="${s.weight ? fmt(s.weight) : ''}" placeholder="0">
          <input inputmode="numeric" enterkeyhint="done" aria-label="Reps série ${si + 1}" data-set="${ei}:${si}" data-f="reps" value="${s.reps}" placeholder="${s.target}">
          <button class="check" data-a="toggle" data-ei="${ei}" data-si="${si}" aria-label="Valider la série ${si + 1}">✓</button>
        </div>`).join('')}
    </div>
    <div class="row" style="gap:16px"><button class="link" data-a="addset" data-ei="${ei}">+ série</button>
      ${e.sets.length > 1 ? `<button class="link" data-a="delset" data-ei="${ei}">− série</button>` : ''}</div>
  </section>`;
}

function viewSummary() {
  const s = state.sessions.find((x) => x.id === ui.summaryId);
  if (!s) { ui.view = 'today'; return viewToday(); }
  const day = findDay(s.dayId);
  const nSets = s.entries.reduce((n, e) => n + e.sets.length, 0);
  const prs = s.prs || [];
  return `
    <div class="summary-big">💪</div>
    <h1 style="text-align:center">${esc(s.dayName)}</h1>
    <p class="muted" style="text-align:center;margin-top:-6px">${dateLabel(s.date, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    <div class="kpis">
      <div class="kpi"><div class="v">${duration(s.end - s.date)}</div><div class="k">Durée</div></div>
      <div class="kpi"><div class="v">${nSets}</div><div class="k">Séries</div></div>
      <div class="kpi"><div class="v">${fmt(Math.round(volume(s.entries)))}</div><div class="k">Volume (kg)</div></div>
      <div class="kpi"><div class="v">${prs.length}</div><div class="k">Record${prs.length > 1 ? 's' : ''}</div></div>
    </div>
    ${prs.length ? `<div class="card">${prs.map((p) => `<div class="pr">🏆 ${esc(p.name)} : ${fmt(Math.round(p.value * 10) / 10)} kg (1RM est., avant ${fmt(Math.round(p.before * 10) / 10)})</div>`).join('')}</div>` : ''}
    <div class="card"><ul class="hist-sets" style="margin:0">
      ${s.entries.map((e) => `<li style="border:0"><b>${esc(e.name)}</b><span class="muted num">${esc(setsLabel(e.sets))}</span></li>`).join('')}
    </ul>${s.notes ? `<p class="muted small" style="margin-bottom:0">📝 ${esc(s.notes)}</p>` : ''}</div>
    ${day ? `<h3>La prochaine fois sur « ${esc(day.name)} »</h3><div class="card"><ul class="preview">
      ${day.exercises.map((ex) => { const t = computeTarget(ex); return `<li><span>${esc(ex.name)}</span><span class="tgt">${weightLabel(t.weight)} · ${repsLabel(t.reps)}</span><span class="badge ${t.kind}">${KIND_LABEL[t.kind]}</span></li>`; }).join('')}
    </ul></div>` : ''}
    <button class="btn primary big" data-a="nav" data-v="today">OK</button>`;
}

function viewProgram() {
  const days = state.program.days;
  return `
    <h1>Programme</h1>
    <p class="muted small" style="margin-top:-6px">Les séances tournent dans l'ordre. Progression : quand tu fais le haut de la fourchette sur toutes les séries, la charge augmente de l'incrément.</p>
    ${days.map((d, di) => `
      <section class="card">
        <div class="row" style="flex-wrap:nowrap">
          <label class="field day-name grow"><input value="${esc(d.name)}" data-p="${di}:-1:name" aria-label="Nom de la séance"></label>
          <button class="icon-btn" data-a="day-move" data-di="${di}" data-dir="-1" aria-label="Monter">↑</button>
          <button class="icon-btn" data-a="day-move" data-di="${di}" data-dir="1" aria-label="Descendre">↓</button>
          <button class="icon-btn danger" data-a="day-del" data-di="${di}" aria-label="Supprimer la séance">✕</button>
        </div>
        ${d.exercises.map((ex, xi) => `
          <div class="ex-edit">
            <div class="row" style="flex-wrap:nowrap">
              <label class="field name grow"><input value="${esc(ex.name)}" data-p="${di}:${xi}:name" aria-label="Nom de l'exercice" placeholder="Nom de l'exercice"></label>
              <button class="icon-btn" data-a="ex-move" data-di="${di}" data-xi="${xi}" data-dir="-1" aria-label="Monter">↑</button>
              <button class="icon-btn" data-a="ex-move" data-di="${di}" data-xi="${xi}" data-dir="1" aria-label="Descendre">↓</button>
              <button class="icon-btn danger" data-a="ex-del" data-di="${di}" data-xi="${xi}" aria-label="Supprimer l'exercice">✕</button>
            </div>
            <div class="ex-grid">
              ${field(di, xi, 'sets', 'Séries', ex.sets, 'numeric')}
              ${field(di, xi, 'repMin', 'Reps min', ex.repMin, 'numeric')}
              ${field(di, xi, 'repMax', 'Reps max', ex.repMax, 'numeric')}
              ${field(di, xi, 'increment', '+ kg', ex.increment, 'decimal')}
              ${field(di, xi, 'startWeight', 'Départ kg', ex.startWeight, 'decimal')}
              ${field(di, xi, 'rest', 'Repos (s)', ex.rest ?? '', 'numeric', state.settings.rest)}
            </div>
          </div>`).join('')}
        <button class="link" data-a="ex-add" data-di="${di}">+ Ajouter un exercice</button>
      </section>`).join('')}
    <button class="btn big" data-a="day-add">+ Ajouter une séance</button>`;
}
function field(di, xi, key, label, val, mode, ph = '') {
  return `<label class="field"><span>${label}</span><input inputmode="${mode}" data-p="${di}:${xi}:${key}" value="${esc(val === '' || val == null ? '' : String(val).replace('.', ','))}" placeholder="${ph}"></label>`;
}

function viewHistory() {
  const tabs = `<div class="chips" style="margin-bottom:12px">
    <button class="chip ${ui.histTab === 'sessions' ? 'on' : ''}" data-a="hist-tab" data-t="sessions">Séances</button>
    <button class="chip ${ui.histTab === 'exercises' ? 'on' : ''}" data-a="hist-tab" data-t="exercises">Exercices</button></div>`;
  if (ui.histTab === 'exercises') return `<h1>Historique</h1>${tabs}${ui.exName ? viewExercise(ui.exName) : viewExerciseList()}`;
  if (!state.sessions.length) return `<h1>Historique</h1>${tabs}<div class="empty">Pas encore de séance enregistrée.</div>`;
  const list = [...state.sessions].reverse();
  return `<h1>Historique</h1>${tabs}
    ${list.map((s) => `
      <details class="card hist-item">
        <summary><span><b>${esc(s.dayName)}</b><br><span class="muted small">${dateLabel(s.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span></span>
          <span class="muted small num" style="text-align:right">${duration(s.end - s.date)}<br>${fmt(Math.round(volume(s.entries)))} kg${(s.prs || []).length ? ' · 🏆' : ''}</span></summary>
        <ul class="hist-sets">${s.entries.map((e) => `<li><b>${esc(e.name)}</b><span class="muted num">${esc(setsLabel(e.sets))}</span></li>`).join('')}</ul>
        ${s.notes ? `<p class="muted small">📝 ${esc(s.notes)}</p>` : ''}
        <button class="link danger" data-a="sess-del" data-id="${s.id}">Supprimer cette séance</button>
      </details>`).join('')}`;
}

function allExerciseNames() {
  const map = new Map();
  for (const s of state.sessions) for (const e of s.entries) {
    const k = norm(e.name);
    const cur = map.get(k) || { name: e.name, count: 0, best: 0, last: 0 };
    cur.count++; cur.best = Math.max(cur.best, entryBest(e)); cur.last = Math.max(cur.last, s.date); cur.name = e.name;
    map.set(k, cur);
  }
  return [...map.values()].sort((a, b) => b.last - a.last);
}
function viewExerciseList() {
  const list = allExerciseNames();
  if (!list.length) return '<div class="empty">Pas encore de données.</div>';
  return list.map((x) => `<button class="list-btn" data-a="ex-open" data-name="${esc(x.name)}"><span>${esc(x.name)}<br><span class="muted small">${x.count} séance${x.count > 1 ? 's' : ''}</span></span>
    <span class="muted small num" style="text-align:right">${x.best ? `1RM est.<br><b>${fmt(Math.round(x.best))} kg</b>` : ''}</span></button>`).join('');
}
function viewExercise(name) {
  const pts = [];
  for (const s of state.sessions) for (const e of s.entries) if (norm(e.name) === norm(name)) {
    pts.push({ t: s.date, top: topWeight(e), rm: entryBest(e), sets: e.sets, vol: volume([e]) });
  }
  const best = pts.reduce((b, p) => (p.rm > (b?.rm || 0) ? p : b), null);
  const bestW = pts.reduce((b, p) => (p.top > (b?.top || 0) ? p : b), null);
  return `
    <button class="link" data-a="ex-back">← Tous les exercices</button>
    <h2 style="margin:6px 0 12px;font-size:1.3rem">${esc(name)}</h2>
    <div class="kpis">
      <div class="kpi"><div class="v">${best && best.rm ? fmt(Math.round(best.rm * 10) / 10) : '—'}</div><div class="k">1RM estimé max (kg)</div></div>
      <div class="kpi"><div class="v">${bestW && bestW.top ? fmt(bestW.top) : '—'}</div><div class="k">Charge max (kg)</div></div>
    </div>
    ${pts.length >= 2 ? `<div class="card">${lineChart(pts.map((p) => ({ x: p.t, y1: p.rm, y2: p.top })))}
      <div class="legend"><span><i style="background:var(--accent)"></i>1RM estimé</span><span><i style="background:var(--good)"></i>Charge de travail</span></div></div>`
      : '<p class="muted small">Le graphique apparaît à partir de 2 séances.</p>'}
    <div class="card"><ul class="hist-sets" style="margin:0">
      ${[...pts].reverse().map((p) => `<li style="border:0;padding:4px 0"><span class="muted small">${dateLabel(p.t)}</span> — <span class="num">${esc(setsLabel(p.sets))}</span></li>`).join('')}
    </ul></div>`;
}

function lineChart(data) {
  const W = 320, H = 170, L = 34, R = 8, T = 10, B = 22;
  const xs = data.map((d) => d.x);
  const ys = data.flatMap((d) => [d.y1, d.y2]).filter((v) => v > 0);
  if (!ys.length) return '<p class="muted small">Pas de charge enregistrée.</p>';
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = Math.max(2, (y1 - y0) * 0.12); y0 = Math.max(0, y0 - pad); y1 += pad;
  const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1;
  const sx = (x) => L + ((x - x0) / Math.max(1, x1 - x0)) * (W - L - R);
  const sy = (y) => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  const ticks = [0, 0.5, 1].map((f) => y0 + f * (y1 - y0));
  const path = (k) => data.filter((d) => d[k] > 0).map((d, i) => `${i ? 'L' : 'M'}${sx(d.x).toFixed(1)},${sy(d[k]).toFixed(1)}`).join(' ');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Progression">
    ${ticks.map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}"/><text class="axis" x="${L - 4}" y="${sy(v) + 3}" text-anchor="end">${Math.round(v)}</text>`).join('')}
    <text class="axis" x="${L}" y="${H - 6}">${dateLabel(x0, { day: 'numeric', month: 'short' })}</text>
    <text class="axis" x="${W - R}" y="${H - 6}" text-anchor="end">${dateLabel(x1, { day: 'numeric', month: 'short' })}</text>
    <path class="l2" d="${path('y2')}"/><path class="l1" d="${path('y1')}"/>
    ${data.filter((d) => d.y1 > 0).map((d) => `<circle class="d1" cx="${sx(d.x)}" cy="${sy(d.y1)}" r="3"/>`).join('')}
  </svg>`;
}

function viewStats() {
  const ss = state.sessions;
  const now = Date.now();
  const wk = startOfWeek(now);
  const thisWeek = ss.filter((s) => s.date >= wk).length;
  // série de semaines consécutives avec au moins une séance
  const weeks = new Set(ss.map((s) => startOfWeek(s.date)));
  let streak = 0; let w = wk;
  if (!weeks.has(w)) w -= 7 * DAY; // la semaine en cours ne casse pas la série
  while (weeks.has(w)) { streak++; w = startOfWeek(w - 3 * DAY); }
  const totalVol = volume(ss.flatMap((s) => s.entries));
  const prCount = ss.reduce((n, s) => n + (s.prs || []).length, 0);

  // heatmap 12 semaines
  const done = new Set(ss.map((s) => dayKey(s.date)));
  const startHeat = wk - 11 * 7 * DAY;
  let cols = '';
  for (let c = 0; c < 12; c++) {
    let cells = '';
    for (let r = 0; r < 7; r++) {
      const t = startHeat + (c * 7 + r) * DAY + 12 * 3600000;
      const future = t > now + DAY;
      cells += `<div class="heat-cell ${done.has(dayKey(t)) ? 'on' : ''} ${dayKey(t) === dayKey(now) ? 'today' : ''}" style="${future ? 'opacity:.3' : ''}" title="${dateLabel(t)}"></div>`;
    }
    cols += `<div class="heat-col">${cells}</div>`;
  }

  // volume hebdo 8 semaines
  const bars = [];
  for (let i = 7; i >= 0; i--) {
    const a = wk - i * 7 * DAY, b = a + 7 * DAY;
    bars.push({ t: a, v: volume(ss.filter((s) => s.date >= a && s.date < b).flatMap((s) => s.entries)) });
  }
  const maxV = Math.max(1, ...bars.map((b) => b.v));
  const W = 320, H = 130, bw = W / bars.length;
  const barSvg = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Volume par semaine">
    ${bars.map((b, i) => { const h = (b.v / maxV) * (H - 34); return `<rect class="bar" x="${i * bw + 4}" y="${H - 18 - h}" width="${bw - 8}" height="${Math.max(h, b.v ? 2 : 0)}" rx="3"/>
      ${b.v ? `<text class="axis" x="${i * bw + bw / 2}" y="${H - 22 - h}" text-anchor="middle">${b.v >= 1000 ? fmt(Math.round(b.v / 100) / 10) + 't' : Math.round(b.v)}</text>` : ''}
      <text class="axis" x="${i * bw + bw / 2}" y="${H - 5}" text-anchor="middle">${dateLabel(b.t, { day: 'numeric', month: 'numeric' })}</text>`; }).join('')}
  </svg>`;

  return `<h1>Stats</h1>
    <div class="kpis">
      <div class="kpi"><div class="v">${thisWeek}</div><div class="k">Séances cette semaine</div></div>
      <div class="kpi"><div class="v">${streak} 🔥</div><div class="k">Semaines d'affilée</div></div>
      <div class="kpi"><div class="v">${ss.length}</div><div class="k">Séances au total</div></div>
      <div class="kpi"><div class="v">${prCount}</div><div class="k">Records battus</div></div>
    </div>
    <h3>Assiduité (12 semaines)</h3>
    <div class="card"><div class="heat">${cols}</div><div class="legend"><span>Lun → Dim, de haut en bas</span></div></div>
    <h3>Volume par semaine (kg soulevés)</h3>
    <div class="card">${barSvg}</div>
    <p class="muted small">Volume total : ${fmt(Math.round(totalVol))} kg</p>`;
}

function viewMore() {
  const st = state.settings;
  const calcW = num(ui.calcWeight, 0);
  return `<h1>Plus</h1>
    ${viewAccount()}
    <h3>Calculateur de disques</h3>
    <div class="card">
      <label class="field"><span>Charge totale (kg)</span><input id="calc" inputmode="decimal" value="${esc(ui.calcWeight)}" placeholder="ex : 82,5"></label>
      <p id="calc-out" style="margin:10px 0 0;font-weight:600">${calcW ? esc(platesLabel(calcW)) : '<span class="muted">Barre de ' + fmt(st.barWeight) + ' kg</span>'}</p>
    </div>
    <h3>Réglages</h3>
    <div class="card">
      <div class="ex-grid" style="grid-template-columns:1fr 1fr;margin:0">
        ${setField('barWeight', 'Barre (kg)', st.barWeight)}
        ${setField('rest', 'Repos par défaut (s)', st.rest)}
        ${setField('deloadAfter', 'Deload après N échecs', st.deloadAfter)}
        ${setField('deloadPct', 'Deload (%)', st.deloadPct)}
      </div>
      <label class="field" style="margin-top:8px"><span>Disques disponibles (kg, séparés par des espaces)</span>
        <input data-s="plates" value="${esc(st.plates.map(fmt).join(' '))}" style="text-align:left"></label>
      <label class="row" style="margin-top:12px"><input type="checkbox" data-s="sound" ${st.sound ? 'checked' : ''} style="width:20px;height:20px"> Son à la fin du repos</label>
    </div>
    <h3>Sauvegarde</h3>
    <div class="card">
      <p class="muted small" style="margin-top:0">${Sync.user
        ? 'Tes données sont sauvegardées dans la base en ligne. Tu peux aussi exporter un fichier JSON (copie de sécurité, ou pour les analyser ailleurs).'
        : 'Sans compte, tes données restent uniquement sur cet appareil (dans le navigateur). Exporte régulièrement un fichier de sauvegarde.'}</p>
      <div class="row gap"><button class="btn sm" data-a="export">⬇️ Exporter</button>
        <label class="btn sm" style="display:inline-block">⬆️ Importer<input type="file" accept="application/json,.json" id="import" hidden></label>
        ${Sync.user ? '' : '<button class="btn sm ghost danger" data-a="reset">Tout effacer</button>'}</div>
    </div>
    <p class="muted small" style="text-align:center">Astuce : ajoute l'app à ton écran d'accueil (Partager → « Sur l'écran d'accueil ») pour l'utiliser comme une vraie app, même hors-ligne.</p>`;
}
function viewAccount() {
  if (!Sync.enabled) {
    return `<h3>Compte</h3><div class="card"><p class="muted small" style="margin:0">Base de données non configurée : les données restent sur cet appareil. (Voir le README pour brancher Supabase.)</p></div>`;
  }
  if (ui.recovery && Sync.user) {
    return `<h3>Nouveau mot de passe</h3><form class="card auth" data-form="newpass">
      <label class="field"><span>Nouveau mot de passe</span><input type="password" name="password" autocomplete="new-password" minlength="6" required></label>
      <button class="btn primary big" ${ui.authBusy ? 'disabled' : ''}>Enregistrer</button></form>`;
  }
  if (Sync.user) {
    const last = Sync.lastSync ? new Date(Sync.lastSync).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'jamais';
    return `<h3>Compte</h3><div class="card">
      <div><b>${esc(Sync.user.email)}</b></div>
      <div class="small" data-sync-status style="margin-top:4px">${esc(Sync.statusLabel())}</div>
      <div class="muted small">Dernière synchro : ${last}</div>
      ${Sync.lastError ? `<div class="small" style="color:var(--bad);margin-top:4px">${esc(Sync.lastError)}</div>` : ''}
      <div class="row gap" style="margin-top:10px"><button class="btn sm" data-a="sync-now">🔄 Synchroniser</button>
        <button class="btn sm ghost danger" data-a="logout">Se déconnecter</button></div></div>`;
  }
  const signup = ui.authMode === 'signup';
  const reset = ui.authMode === 'reset';
  return `<h3>Compte</h3>
    <form class="card auth" data-form="${ui.authMode}">
      <p class="muted small" style="margin-top:0">${reset ? 'On t\'envoie un lien par email pour choisir un nouveau mot de passe.'
        : 'Connecte-toi pour sauvegarder tes séances dans la base de données et les retrouver sur tous tes appareils.'}</p>
      <label class="field"><span>Email</span><input type="email" name="email" autocomplete="email" inputmode="email" required></label>
      ${reset ? '' : `<label class="field" style="margin-top:8px"><span>Mot de passe${signup ? ' (6 caractères min.)' : ''}</span>
        <input type="password" name="password" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="6" required></label>`}
      <button class="btn primary big" ${ui.authBusy ? 'disabled' : ''}>${ui.authBusy ? '…' : reset ? 'Envoyer le lien' : signup ? 'Créer mon compte' : 'Se connecter'}</button>
      <div class="row between" style="margin-top:6px">
        <button type="button" class="link" data-a="auth-mode" data-m="${signup ? 'login' : 'signup'}">${signup ? 'J\'ai déjà un compte' : 'Créer un compte'}</button>
        ${reset ? '<button type="button" class="link" data-a="auth-mode" data-m="login">Retour</button>'
          : '<button type="button" class="link" data-a="auth-mode" data-m="reset">Mot de passe oublié ?</button>'}
      </div>
    </form>`;
}

const AUTH_ERRORS = {
  'Invalid login credentials': 'Email ou mot de passe incorrect.',
  'Email not confirmed': 'Confirme d\'abord ton email (regarde dans ta boîte mail).',
  'User already registered': 'Un compte existe déjà avec cet email.',
};
const authMsg = (e) => AUTH_ERRORS[e?.message] || e?.message || 'Erreur, réessaie.';

document.addEventListener('submit', async (ev) => {
  const form = ev.target.closest('[data-form]');
  if (!form) return;
  ev.preventDefault();
  const kind = form.dataset.form;
  const email = form.email?.value.trim();
  const password = form.password?.value;
  if (!navigator.onLine) { toast('Pas de connexion internet'); return; }
  ui.authBusy = true; render();
  try {
    if (kind === 'login') { await Sync.signIn(email, password); toast('Connecté ✅'); }
    else if (kind === 'signup') {
      const needConfirm = await Sync.signUp(email, password);
      if (needConfirm) { ui.authMode = 'login'; toast('📧 Clique sur le lien reçu par email, puis connecte-toi.'); }
      else toast('Compte créé ✅');
    } else if (kind === 'reset') { await Sync.resetPassword(email); ui.authMode = 'login'; toast('📧 Email envoyé'); }
    else if (kind === 'newpass') { await Sync.updatePassword(password); ui.recovery = false; toast('Mot de passe modifié ✅'); }
  } catch (e) { toast(authMsg(e)); }
  ui.authBusy = false;
  render();
});

function setField(key, label, val) {
  return `<label class="field"><span>${label}</span><input inputmode="decimal" data-s="${key}" value="${esc(String(val).replace('.', ','))}"></label>`;
}

/* ---------------- Rendu ---------------- */

function render() {
  const views = { today: viewToday, program: viewProgram, history: viewHistory, stats: viewStats, more: viewMore, summary: viewSummary };
  $('#app').innerHTML = (views[ui.view] || viewToday)();
  const navView = ui.view === 'summary' ? 'today' : ui.view;
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === navView));
  tick();
}

/* ---------------- Événements ---------------- */

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-a]');
  if (!el) return;
  // Débloque l'audio sur iOS au premier geste
  if (!audioCtx && state.settings.sound) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* ignore */ } }
  const d = el.dataset;
  const P = state.program;
  switch (d.a) {
    case 'nav': ui.view = d.v; if (d.v === 'history') ui.exName = null; render(); window.scrollTo(0, 0); break;
    case 'start':
      if (state.active) { toast('Une séance est déjà en cours'); ui.view = 'today'; render(); break; }
      startSession(d.id); break;
    case 'toggle': toggleSet(+d.ei, +d.si); break;
    case 'warmup': { const e = state.active.entries[+d.ei]; e.showWarmup = !e.showWarmup; save(); render(); break; }
    case 'addset': {
      const e = state.active.entries[+d.ei];
      const last = e.sets[e.sets.length - 1];
      e.sets.push({ weight: last?.weight || 0, reps: last?.target || 8, target: last?.target || 8, done: false });
      save(); render(); break;
    }
    case 'delset': { const e = state.active.entries[+d.ei]; if (e.sets.length > 1) e.sets.pop(); save(); render(); break; }
    case 'finish': finishSession(); break;
    case 'cancel': cancelSession(false); break;
    case 'timer-add': addTimer(+d.s); break;
    case 'timer-stop': stopTimer(); break;
    case 'open-summary': ui.view = 'summary'; ui.summaryId = d.id; render(); window.scrollTo(0, 0); break;

    case 'day-add':
      P.days.push({ id: uid(), name: `Séance ${String.fromCharCode(65 + P.days.length)}`, exercises: [] });
      save(); Sync.profileChanged(); render(); break;
    case 'day-del':
      if (confirm(`Supprimer « ${P.days[+d.di].name} » ? L'historique est conservé.`)) { P.days.splice(+d.di, 1); save(); Sync.profileChanged(); render(); }
      break;
    case 'day-move': move(P.days, +d.di, +d.dir); save(); Sync.profileChanged(); render(); break;
    case 'ex-add':
      P.days[+d.di].exercises.push({ id: uid(), name: '', sets: 3, repMin: 8, repMax: 12, increment: 2.5, startWeight: 0, rest: null });
      save(); Sync.profileChanged(); render();
      { const inputs = document.querySelectorAll(`[data-p^="${d.di}:"][data-p$=":name"]`); const last = inputs[inputs.length - 1]; if (last) last.focus(); }
      break;
    case 'ex-del': {
      const ex = P.days[+d.di].exercises[+d.xi];
      if (confirm(`Supprimer « ${ex.name || 'cet exercice'} » ? L'historique est conservé.`)) { P.days[+d.di].exercises.splice(+d.xi, 1); save(); Sync.profileChanged(); render(); }
      break;
    }
    case 'ex-move': move(P.days[+d.di].exercises, +d.xi, +d.dir); save(); Sync.profileChanged(); render(); break;

    case 'hist-tab': ui.histTab = d.t; ui.exName = null; render(); break;
    case 'ex-open': ui.exName = d.name; render(); window.scrollTo(0, 0); break;
    case 'ex-back': ui.exName = null; render(); break;
    case 'sess-del':
      if (confirm('Supprimer définitivement cette séance de l\'historique ?')) {
        state.sessions = state.sessions.filter((s) => s.id !== d.id); save(); Sync.sessionDeleted(d.id); render();
      }
      break;

    case 'export': exportData(); break;
    case 'nudge-off': try { localStorage.setItem('muscu.nudge', '1'); } catch { /* ignore */ } render(); break;
    case 'auth-mode': ui.authMode = d.m; render(); break;
    case 'sync-now': Sync.syncNow().then(() => { render(); toast(Sync.lastError ? '⚠️ ' + Sync.lastError : 'Synchronisé ☁️'); }); break;
    case 'logout': {
      const n = Sync.pendingCount();
      const msg = n ? `⚠️ ${n} changement(s) pas encore envoyé(s) seront perdus. Se déconnecter quand même ?`
        : 'Se déconnecter ? Tes données restent dans la base et seront retirées de cet appareil.';
      if (confirm(msg)) Sync.signOut().then(() => toast('Déconnecté'));
      break;
    }
    case 'reset':
      if (confirm('Effacer TOUTES les données (programme + historique) ? Pense à exporter avant.') && confirm('Vraiment sûr ?')) {
        localStorage.removeItem(STORAGE_KEY); state = load(); stopTimer(); save(); render(); toast('Données effacées');
      }
      break;
  }
});

function move(arr, i, dir) {
  const j = i + dir;
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
}

document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.dataset.set) {
    const [ei, si] = el.dataset.set.split(':').map(Number);
    const e = state.active.entries[ei];
    const f = el.dataset.f;
    const old = e.sets[si][f];
    const v = f === 'reps' ? Math.max(0, Math.round(num(el.value, 0))) : Math.max(0, num(el.value, 0));
    e.sets[si][f] = v;
    // La charge modifiée se propage aux séries suivantes non validées qui avaient la même charge
    if (f === 'weight') {
      for (let k = si + 1; k < e.sets.length; k++) {
        const s = e.sets[k];
        if (!s.done && s.weight === old) {
          s.weight = v;
          const inp = document.querySelector(`[data-set="${ei}:${k}"][data-f="weight"]`);
          if (inp) inp.value = v ? fmt(v) : '';
        }
      }
    }
    save();
    return;
  }
  if (el.hasAttribute('data-note')) { state.active.notes = el.value; save(); return; }
  if (el.dataset.p) {
    const [di, xi, key] = el.dataset.p.split(':');
    const day = state.program.days[+di];
    if (+xi === -1) { day.name = el.value; save(); Sync.profileChanged(); return; }
    const ex = day.exercises[+xi];
    if (key === 'name') ex.name = el.value;
    else if (key === 'rest') ex.rest = el.value.trim() === '' ? null : Math.max(0, Math.round(num(el.value, 0)));
    else if (['sets', 'repMin', 'repMax'].includes(key)) ex[key] = Math.max(key === 'sets' ? 1 : 0, Math.round(num(el.value, ex[key])));
    else ex[key] = Math.max(0, num(el.value, 0));
    save();
    Sync.profileChanged();
    return;
  }
  if (el.dataset.s) {
    const k = el.dataset.s;
    if (k === 'sound') state.settings.sound = el.checked;
    else if (k === 'plates') state.settings.plates = el.value.split(/[\s;]+/).map((x) => num(x, 0)).filter((x) => x > 0);
    else state.settings[k] = Math.max(0, num(el.value, DEFAULT_SETTINGS[k]));
    save();
    Sync.profileChanged();
    return;
  }
  if (el.id === 'calc') {
    ui.calcWeight = el.value;
    const w = num(el.value, 0);
    $('#calc-out').textContent = w ? platesLabel(w) : '';
  }
});

// Valeurs incohérentes corrigées en quittant le champ (ex : reps min > reps max)
document.addEventListener('change', (ev) => {
  if (ev.target.dataset.p) {
    for (const d of state.program.days) for (const ex of d.exercises) if (ex.repMin > ex.repMax) [ex.repMin, ex.repMax] = [ex.repMax, ex.repMin];
    save();
  }
  if (ev.target.id === 'import') importData(ev.target.files[0]);
});

// Sélectionne le contenu d'un champ numérique au focus (plus rapide à modifier au pouce)
document.addEventListener('focusin', (ev) => {
  if (ev.target.matches('.set-row input')) setTimeout(() => ev.target.select(), 0);
});

function exportData() {
  const blob = new Blob([JSON.stringify({ app: 'muscu-log', version: 1, exportedAt: new Date().toISOString(), program: state.program, settings: state.settings, sessions: state.sessions }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `muscu-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Sauvegarde exportée');
}
function importData(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const data = JSON.parse(r.result);
      if (!data.program || !Array.isArray(data.sessions)) throw new Error('format');
      if (!confirm(`Importer ${data.sessions.length} séance(s) ? Les données actuelles seront remplacées.`)) return;
      const { app, version, exportedAt, sync, ...rest } = data;
      const keepSync = state.sync;
      state = migrate(rest);
      state.sync = keepSync;
      save(); Sync.allChanged(); render(); toast('Données importées ✅');
    } catch { toast('Fichier invalide'); }
  };
  r.readAsText(file);
}

/* ---------------- Démarrage ---------------- */

if (state.active) ui.view = 'today';
render();
Sync.init().catch((e) => console.warn('Sync init', e));

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
