'use strict';

/* ============================================================
   Événements (clics, saisies) et démarrage de l'app.
   Dépend de core.js et views.js.
   ============================================================ */

/* ---------------- Événements ---------------- */

function programChanged() { save(); Sync.profileChanged(); }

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
      startSession(d.id, ui.budget); break;
    case 'budget': ui.budget = ui.budget === +d.v ? null : +d.v; render(); break;
    case 'why': {
      if (ev.target.closest('.full button')) break;
      ui.why.has(d.k) ? ui.why.delete(d.k) : ui.why.add(d.k);
      render(); break;
    }
    case 'entry-why': { const e = state.active.entries[+d.ei]; e.showWhy = !e.showWhy; save(); render(); break; }
    case 'toggle': toggleSet(+d.ei, +d.si); break;
    case 'apply-sug': {
      const e = state.active.entries[+d.ei];
      if (e.suggest) e.sets.forEach((s) => { if (!s.done) s.weight = e.suggest.weight; });
      e.suggest = null; save(); render(); toast('Charge ajustée'); break;
    }
    case 'dismiss-sug': state.active.entries[+d.ei].suggest = null; save(); render(); break;
    case 'warmup': { const e = state.active.entries[+d.ei]; e.showWarmup = !e.showWarmup; save(); render(); break; }
    case 'addset': {
      const e = state.active.entries[+d.ei];
      const last = e.sets[e.sets.length - 1];
      e.sets.push({ weight: last?.weight || 0, reps: last?.target || 8, target: last?.target || 8, rir: null, done: false });
      save(); render(); break;
    }
    case 'delset': { const e = state.active.entries[+d.ei]; if (e.sets.length > 1) e.sets.pop(); save(); render(); break; }
    case 'finish': finishSession(); break;
    case 'cancel': cancelSession(false); break;
    case 'timer-add': addTimer(+d.s); break;
    case 'timer-stop': stopTimer(); break;
    case 'open-summary': ui.view = 'summary'; ui.summaryId = d.id; render(); window.scrollTo(0, 0); break;

    case 'deload-start': startDeload(); break;
    case 'deload-stop': state.settings.deload = null; state.settings.lastDeloadAt = Date.now(); programChanged(); render(); break;
    case 'deload-snooze': state.settings.deloadSnooze = Date.now() + WEEK; programChanged(); render(); break;
    case 'set-opt': state.settings[d.k] = d.v; programChanged(); render(); break;
    case 'analysis-toggle': ev.preventDefault(); ui.analysisOpen = ui.analysisOpen === false; render(); break;

    case 'day-add':
      P.days.push({ id: uid(), name: `Séance ${String.fromCharCode(65 + P.days.length)}`, exercises: [] });
      programChanged(); render(); break;
    case 'day-del':
      if (confirm(`Supprimer « ${P.days[+d.di].name} » ? L'historique est conservé.`)) { P.days.splice(+d.di, 1); programChanged(); render(); }
      break;
    case 'day-move': move(P.days, +d.di, +d.dir); programChanged(); render(); break;
    case 'ex-add': {
      const ex = newExercise('', 3, 8, 12, 2.5, 0);
      P.days[+d.di].exercises.push(ex);
      ui.openEx.add(ex.id);
      programChanged(); render();
      document.querySelector(`[data-p="${d.di}:${P.days[+d.di].exercises.length - 1}:name"]`)?.focus();
      break;
    }
    case 'ex-open': ui.openEx.has(d.id) ? ui.openEx.delete(d.id) : ui.openEx.add(d.id); render(); break;
    case 'ex-del': {
      const ex = P.days[+d.di].exercises[+d.xi];
      if (confirm(`Supprimer « ${ex.name || 'cet exercice'} » ? L'historique est conservé.`)) {
        const list = P.days[+d.di].exercises;
        list.splice(+d.xi, 1);
        if (list.length) list[list.length - 1].superset = false;
        programChanged(); render();
      }
      break;
    }
    case 'ex-move': {
      const list = P.days[+d.di].exercises;
      move(list, +d.xi, +d.dir);
      if (list.length) list[list.length - 1].superset = false;
      programChanged(); render(); break;
    }
    case 'rest-set': { const ex = P.days[+d.di].exercises[+d.xi]; ex.rest = +d.v; programChanged(); render(); break; }

    case 'hist-tab': ui.histTab = d.t; ui.exName = null; render(); break;
    case 'ex-hist': ui.exName = d.name; render(); window.scrollTo(0, 0); break;
    case 'ex-back': ui.exName = null; render(); break;
    case 'sess-del':
      if (confirm('Supprimer définitivement cette séance de l\'historique ?')) {
        state.sessions = state.sessions.filter((s) => s.id !== d.id); save(); Sync.sessionDeleted(d.id); render();
      }
      break;

    case 'gen-set': {
      const g = genParams();
      g.p[d.k] = ['days', 'duration'].includes(d.k) ? +d.v : d.v;
      render(); break;
    }
    case 'gen-prio': {
      const g = genParams();
      g.p.priorities = g.p.priorities.includes(d.v) ? g.p.priorities.filter((x) => x !== d.v) : [...g.p.priorities, d.v].slice(-3);
      render(); break;
    }
    case 'gen-swap-open': ui.genSwap = { di: +d.di, xi: +d.xi }; render(); break;
    case 'gen-swap-close': ui.genSwap = null; render(); break;
    case 'gen-swap': case 'gen-swap-custom': case 'gen-remove': {
      const g = genParams();
      const { di, xi } = ui.genSwap || {};
      const day = g.result?.program.days[di];
      const ex = day?.exercises[xi];
      if (!ex) break;
      if (d.a === 'gen-remove') {
        if (day.exercises.length <= 1) { toast('Garde au moins un exercice'); break; }
        if (xi > 0 && day.exercises[xi - 1].superset) day.exercises[xi - 1].superset = ex.superset;
        day.exercises.splice(xi, 1);
        applyGenChange(); toast('Exercice retiré'); break;
      }
      let next;
      if (d.a === 'gen-swap') {
        const alt = alternativesFor(ex, g.p, day.exercises)[+d.k];
        if (!alt) break;
        next = swapExercise(ex, g.p, alt.def, alt.slot);
      } else {
        const name = ($('#swap-custom')?.value || '').trim();
        if (!name) { toast('Écris le nom de l\'exercice'); break; }
        next = swapExercise(ex, g.p, null, name);
      }
      // Même exercice dans d'autres séances (socle) : on le remplace partout pour garder la fréquence par mouvement
      let count = 0;
      for (const dd of g.result.program.days) {
        dd.exercises.forEach((x, i) => {
          if (x.name !== ex.name || dd.exercises.some((y) => y.name === next.name)) return;
          dd.exercises[i] = x === ex ? next : { ...swapExercise(x, g.p, d.a === 'gen-swap' ? findDef(next.name) : null, d.a === 'gen-swap' ? next.slot : next.name) };
          count++;
        });
      }
      if (!count) day.exercises[xi] = next;
      applyGenChange();
      toast(`${ex.name} → ${next.name}${count > 1 ? ` (dans ${count} séances)` : ''}`);
      break;
    }
    case 'gen-run': case 'gen-again': {
      const g = genParams();
      g.p.trend = !!$('#gen-trend')?.checked;
      if (d.a === 'gen-again') g.p.seed = (g.p.seed || 0) + 1;
      g.result = generateProgram(g.p);
      ui.genSwap = null;
      render();
      document.getElementById('gen-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      break;
    }
    case 'gen-save': {
      const g = genParams();
      if (!g.result) break;
      const prog = g.result.program;
      state.program.library = [...(state.program.library || []), prog];
      if (d.use) {
        if (!activateProgram(prog.id)) { programChanged(); break; }
        toast('Programme activé ✅');
        ui.gen = null; ui.view = 'today';
      } else {
        programChanged(); toast('Programme enregistré'); ui.gen = null; ui.view = 'programs';
      }
      render(); window.scrollTo(0, 0); break;
    }
    case 'prog-use': if (activateProgram(d.id)) { toast('Programme activé ✅'); ui.view = 'program'; render(); window.scrollTo(0, 0); } break;
    case 'prog-new': {
      if (state.active) { toast('Termine la séance en cours d\'abord'); break; }
      const p = { id: uid(), name: 'Nouveau programme', days: [{ id: uid(), name: 'Séance A', exercises: [] }] };
      state.program.library = [...(state.program.library || []), p];
      activateProgram(p.id); ui.view = 'program'; render(); window.scrollTo(0, 0); break;
    }
    case 'prog-dup': {
      const src = d.id === state.program.id ? state.program : (state.program.library || []).find((p) => p.id === d.id);
      if (!src) break;
      state.program.library = [...(state.program.library || []), cloneProgram(src)];
      programChanged(); render(); toast('Programme dupliqué'); break;
    }
    case 'prog-rename': {
      const tgt = d.id === state.program.id ? state.program : (state.program.library || []).find((p) => p.id === d.id);
      const name = tgt && prompt('Nom du programme', tgt.name);
      if (name && name.trim()) { tgt.name = name.trim(); programChanged(); render(); }
      break;
    }
    case 'prog-del': {
      const tgt = (state.program.library || []).find((p) => p.id === d.id);
      if (tgt && confirm(`Supprimer le programme « ${tgt.name} » ? L'historique des séances est conservé.`)) {
        state.program.library = state.program.library.filter((p) => p.id !== d.id); programChanged(); render();
      }
      break;
    }
    case 'sess-swap-open': ui.swapEntry = ui.swapEntry === +d.ei ? null : +d.ei; ui.swapReason = 'busy'; render(); break;
    case 'sess-swap-close': ui.swapEntry = null; render(); break;
    case 'sess-swap-reason': ui.swapReason = d.v; render(); break;
    case 'sess-swap': case 'sess-swap-custom': {
      const ei = ui.swapEntry;
      if (ei == null || !state.active) break;
      let msg;
      if (d.a === 'sess-swap') {
        const alt = sessionAlternatives(ei)[+d.k];
        if (!alt) break;
        msg = swapInSession(ei, alt.def, alt.slot, null, ui.swapReason || 'busy');
      } else {
        const name = ($('#sess-swap-custom')?.value || '').trim();
        if (!name) { toast('Écris le nom de l\'exercice'); break; }
        msg = swapInSession(ei, null, null, name, ui.swapReason || 'busy');
      }
      ui.swapEntry = null;
      render();
      toast(msg);
      break;
    }
    case 'coach-ok': (state.settings.coachLog || []).forEach((x) => { x.seen = true; }); programChanged(); render(); break;
    case 'coach-undo': if (undoCoach(d.id)) { toast('Changement annulé'); render(); } else toast('Impossible d\'annuler (exercice déjà modifié)'); break;
    case 'calib-reset': if (confirm('Repartir de zéro pour la calibration du RIR ?')) { state.settings.rirBiasResetAt = Date.now(); programChanged(); render(); } break;
    case 'goal-form': ui.goalForm = !ui.goalForm; render(); break;
    case 'goal-add': {
      const name = $('#goal-ex')?.value;
      const target = num($('#goal-target')?.value, 0);
      if (!name || !(target > 0)) { toast('Choisis un exercice et une charge'); break; }
      state.settings.goals = [...(state.settings.goals || []), { id: uid(), name, target }];
      ui.goalForm = false; programChanged(); render(); break;
    }
    case 'goal-del': state.settings.goals = (state.settings.goals || []).filter((g) => g.id !== d.id); programChanged(); render(); break;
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
    if (f === 'est') {
      e.sets[si].est = el.value === '' ? null : +el.value;
      el.classList.toggle('set', el.value !== '');
      save();
      return;
    }
    if (f === 'rir') {
      e.sets[si].rir = el.value === '' ? null : +el.value;
      el.classList.toggle('set', el.value !== '');
      // Si la série est déjà validée, le RIR peut déclencher un ajustement
      if (e.sets[si].done && science() && !state.active.deload && e.sets.some((x, i) => i > si && !x.done)) {
        e.suggest = liveAdjust(exOfEntry(e), e.sets[si], e.sets[si].target, state.settings, bwOffset(exOfEntry(e)));
        save(); render(); return;
      }
      save();
      return;
    }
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
  if (el.dataset.p && el.tagName === 'INPUT' && el.type !== 'checkbox') {
    const [di, xi, key] = el.dataset.p.split(':');
    const day = state.program.days[+di];
    if (+xi === -1) { day.name = el.value; programChanged(); return; }
    const ex = day.exercises[+xi];
    if (key === 'name' || key === 'note') ex[key] = el.value;
    else if (key === 'rest' || key === 'rir') ex[key] = el.value.trim() === '' ? null : Math.max(0, Math.round(num(el.value, 0)));
    else if (['sets', 'repMin', 'repMax'].includes(key)) ex[key] = Math.max(key === 'sets' ? 1 : 0, Math.round(num(el.value, ex[key])));
    else ex[key] = Math.max(0, num(el.value, 0));
    programChanged();
    return;
  }
  if (el.dataset.s && el.type !== 'checkbox') {
    const k = el.dataset.s;
    if (k === 'plates') state.settings.plates = el.value.split(/[\s;]+/).map((x) => num(x, 0)).filter((x) => x > 0);
    else if (k === 'bodyWeight') state.settings.bodyWeight = el.value.trim() === '' ? null : Math.max(0, num(el.value, 0)) || null;
    else state.settings[k] = Math.max(k === 'daysPerWeek' ? 1 : 0, num(el.value, DEFAULT_SETTINGS[k]));
    programChanged();
    return;
  }
  if (el.id === 'calc') {
    ui.calcWeight = el.value;
    const w = num(el.value, 0);
    $('#calc-out').textContent = w ? platesLabel(w) : '';
  }
});

document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset.p) {
    const [di, xi, key] = el.dataset.p.split(':');
    const ex = +xi >= 0 ? state.program.days[+di].exercises[+xi] : null;
    if (ex) {
      if (key === 'm0' || key === 'm1') {
        const m = [...exerciseMuscles(ex)];
        m[key === 'm0' ? 0 : 1] = el.value;
        ex.muscles = m.filter(Boolean).filter((x, i, a) => a.indexOf(x) === i);
        ex.autoMuscles = false;
      } else if (key === 'type') { ex.type = el.value; ex.autoMuscles = false; }
      else if (key === 'superset') ex.superset = el.checked;
      else if (key === 'bw') { ex.bw = el.checked; ex.bwFactor = inferBodyweight(ex.name) || 1; }
      else if (key === 'name' && ex.autoMuscles !== false) {
        const inf = inferExercise(ex.name);
        if (inf) { ex.muscles = inf.muscles; ex.type = inf.type; }
      }
      let swapped = false;
      if (ex.repMin > ex.repMax) { [ex.repMin, ex.repMax] = [ex.repMax, ex.repMin]; swapped = true; }
      programChanged();
      // Pas de re-rendu pour les champs texte : on ne veut pas voler le focus du champ suivant
      if (el.tagName === 'SELECT' || el.type === 'checkbox' || swapped) render();
      return;
    }
    programChanged();
    return;
  }
  if (el.dataset.s && el.type === 'checkbox') {
    state.settings[el.dataset.s] = el.checked;
    programChanged();
    return;
  }
  if (el.id === 'import') importData(el.files[0]);
});

// Sélectionne le contenu d'un champ numérique au focus (plus rapide à modifier au pouce)
document.addEventListener('focusin', (ev) => {
  if (ev.target.matches('.set-row input')) setTimeout(() => ev.target.select(), 0);
});

function exportData() {
  const blob = new Blob([JSON.stringify({ app: 'muscu-log', version: 2, exportedAt: new Date().toISOString(), program: state.program, settings: state.settings, sessions: state.sessions }, null, 2)], { type: 'application/json' });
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
autoAdjustPlateaus();
render();
Sync.init().catch((e) => console.warn('Sync init', e));

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
