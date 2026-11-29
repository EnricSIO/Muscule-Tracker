'use strict';

/* ============================================================
   Écrans (vues) : fonctions qui renvoient du HTML à partir de l'état.
   Dépend de core.js, science.js, generator.js, sync.js.
   ============================================================ */

/* ---------------- Vues ---------------- */

function targetRow(ex, t, label, key) {
  const open = ui.why.has(key);
  return `<li class="tap" data-a="why" data-k="${key}">
      <span>${label ? `<span class="lbl-badge">${label}</span>` : ''}${esc(ex.name)}</span>
      <span class="tgt">${weightLabel(t.weight, ex)} · ${repsLabel(t.reps)}${science() && Number.isFinite(t.rir) ? ` <span class="muted small">@${t.rir} RIR</span>` : ''}</span>
      <span class="row" style="gap:6px"><span class="badge ${t.kind}">${KIND_LABEL[t.kind]}</span>${t.plateau ? '<span class="badge retry">Plateau</span>' : ''}<span class="muted small">${open ? '▲' : 'Pourquoi ?'}</span></span>
      ${open ? `<div class="full"><div class="small">${esc(t.msg)}</div>${whyHtml(t)}</div>` : ''}
    </li>`;
}

function viewToday() {
  if (state.active) return viewActive();
  const nd = nextDay();
  if (!nd) return `<div class="empty">Aucune séance dans ton programme.<br><br><button class="btn primary" data-a="nav" data-v="program">Créer mon programme</button></div>`;
  const weekCount = state.sessions.filter((s) => s.date >= startOfWeek(Date.now())).length;
  const last = state.sessions[state.sessions.length - 1];
  const others = state.program.days.filter((d) => d.id !== nd.id);
  const labels = groupLabels(nd.exercises);
  const dl = state.settings.deload;
  const advice = deloadStatus();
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
    ${dl && dl.left > 0 ? `<div class="card alert deload" style="margin-top:10px"><b>🧘 Décharge en cours</b>
        <p class="small" style="margin:4px 0">Encore ${dl.left} séance${dl.left > 1 ? 's' : ''} allégée${dl.left > 1 ? 's' : ''} : moitié des séries, −10 % de charge.</p>
        <button class="link small" data-a="deload-stop">Arrêter la décharge</button></div>` : ''}
    ${coachCard()}
    ${(() => { const gap = last ? Math.floor((Date.now() - last.date) / DAY) : 0; return gap >= 14 ? `<div class="card alert" style="margin-top:10px;border-color:var(--accent)"><b>👋 Bon retour !</b>
      <p class="small" style="margin:4px 0 0">${gap} jours depuis ta dernière séance. J'ai allégé les charges pour reprendre en douceur ; elles remonteront vite selon ton RIR.</p>
      <div class="muted small">📚 ${esc(refShort('bosquet2013'))}</div></div>` : ''; })()}
    ${advice ? `<div class="card alert retry" style="margin-top:10px"><b>🧪 Décharge conseillée</b>
        <p class="small" style="margin:4px 0">${esc(advice.reason)} Une semaine allégée (moitié des séries, −10 % de charge) permet de récupérer puis de repartir plus fort.</p>
        <div class="muted small">📚 ${advice.refs.map((k) => esc(refShort(k))).join(' · ')}</div>
        <div class="row gap" style="margin-top:8px"><button class="btn sm primary" data-a="deload-start">Lancer la décharge</button>
          <button class="link" data-a="deload-snooze">Plus tard</button></div></div>` : ''}
    <section class="card" style="margin-top:10px">
      <div class="muted small">Prochaine séance${science() ? ' · 🧪 recommandations science-based' : ''}</div>
      <h1>${esc(nd.name)}</h1>
      <ul class="preview">
        ${nd.exercises.map((ex, i) => targetRow(ex, computeTarget(ex), labels[i], `p-${ex.id}`)).join('') || '<li class="muted">Aucun exercice</li>'}
      </ul>
      ${timeBox(nd)}
      <button class="btn primary big" data-a="start" data-id="${nd.id}">Démarrer la séance${ui.budget ? ` (${ui.budget} min)` : ''}</button>
    </section>
    ${others.length ? `<h3>Ou faire une autre séance</h3>
      <div class="chips">${others.map((d) => `<button class="chip" data-a="start" data-id="${d.id}">${esc(d.name)}</button>`).join('')}</div>` : ''}
    ${last ? `<h3>Dernière séance</h3>
      <button class="list-btn" data-a="open-summary" data-id="${last.id}"><span>${esc(last.dayName)}</span><span class="muted">${dateLabel(last.date)}${daysAgo(last.date)}</span></button>` : ''}
  `;
}
function coachCard() {
  const log = (state.settings.coachLog || []).filter((x) => !x.seen);
  if (!log.length) return '';
  return `<div class="card coach" style="margin-top:10px"><b>🤖 J'ai ajusté ton programme</b>
    ${log.map((x) => `<div class="coach-item"><div class="small"><b>${esc(x.text)}</b> <span class="muted">(${esc(x.day || '')})</span></div>
      <div class="muted small">${esc(x.why)}${x.refs && x.refs.length ? ` 📚 ${x.refs.map((k) => esc(refShort(k))).join(' · ')}` : ''}</div>
      ${x.prev ? `<button class="link small" data-a="coach-undo" data-id="${x.id}">Annuler ce changement</button>` : ''}</div>`).join('')}
    <button class="btn sm" data-a="coach-ok" style="margin-top:6px">OK, compris</button></div>`;
}

function timeBox(day) {
  const est = dayMinutes(day);
  const fit = ui.budget ? fitToTime(day.exercises, ui.budget, restFallback(), durationFactor(day)) : null;
  const opts = [30, 45, 60, 75].filter((m) => m < est);
  return `<div class="timebox">
    <div class="small">⏱ Durée estimée : <b>~${est} min</b>${durationFactor(day) !== 1 ? ' <span class="muted">(calibrée sur tes séances)</span>' : ''}</div>
    ${opts.length ? `<div class="row" style="gap:6px;margin-top:6px"><span class="muted small">Pressé ?</span>
      ${opts.map((m) => `<button class="chip sm ${ui.budget === m ? 'on' : ''}" data-a="budget" data-v="${m}">${m} min</button>`).join('')}</div>` : ''}
    ${fit ? `<div class="muted small" style="margin-top:6px">${fit.removed
      ? `On garde l'intensité et les polyarticulaires, et on retire ${fit.removed} série${fit.removed > 1 ? 's' : ''} (isolation d'abord) → ~${fit.minutes} min. Réduire le volume en gardant la charge préserve les acquis à court terme. 📚 ${esc(refShort('bickel2011'))}`
      : 'Ça tient déjà dans ce temps.'}</div>` : ''}
  </div>`;
}

function daysAgo(ts) {
  const d = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / DAY);
  return d === 0 ? " · aujourd'hui" : d === 1 ? ' · hier' : ` · il y a ${d} j`;
}

function lastLabel(e) {
  const h = exHistory(exOfEntry(e) || e.exId)[0];
  return h ? `Dernière fois : ${setsLabel(h.entry.sets)}` : 'Jamais fait';
}

function viewActive() {
  const a = state.active;
  let html = '';
  for (let i = 0; i < a.entries.length;) {
    const g = a.entries[i].group;
    if (!g) { html += entryCard(a.entries[i], i); i++; continue; }
    let j = i;
    let cards = '';
    while (j < a.entries.length && a.entries[j].group === g) { cards += entryCard(a.entries[j], j); j++; }
    const mem = a.entries.slice(i, j);
    const flow = mem.map((x) => `${x.label} ${x.rest > 0 ? `→ ${mmssRest(x.rest)}` : '→ enchaîne'}`).join(' ');
    const cycle = mem.reduce((t, x) => t + x.rest + SET_SECONDS, 0) - SET_SECONDS;
    html += `<div class="superset"><div class="superset-h">🔗 Superset : ${esc(flow)}<br><span class="muted">≈ ${mmssRest(cycle)} entre deux séries du même exercice</span></div>${cards}</div>`;
    i = j;
  }
  return `
    <div class="session-head"><div><div class="muted small">Séance en cours${a.deload ? ' · 🧘 décharge' : ''}${a.budget ? ` · ⏱ ${a.budget.minutes} min (−${a.budget.removed} séries)` : ''}</div><h1>${esc(a.dayName)}</h1></div>
      <div class="elapsed" id="elapsed">${mmss(Date.now() - a.start)}</div></div>
    ${html}
    <div class="card"><label class="lbl" for="notes">Notes de séance</label>
      <textarea id="notes" data-note rows="3" placeholder="Sensations, sommeil, douleur…">${esc(a.notes)}</textarea></div>
    <div class="row gap"><button class="btn ghost danger" data-a="cancel">Abandonner</button>
      <button class="btn primary grow" data-a="finish">Terminer la séance</button></div>`;
}

function entryCard(e, ei) {
  const ex = exOfEntry(e);
  const t = e.target;
  const done = e.sets.filter((s) => s.done).length;
  const w = e.sets[0]?.weight || 0;
  const step = ex?.increment || 2.5;
  const wu = ex && ex.bw ? [] : warmupSets(w, step);
  const rir = state.settings.logRir;
  const rirOpts = (v) => `<option value="">RIR</option>${[0, 1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${v === n ? 'selected' : ''}>${n === 5 ? '5+' : n}</option>`).join('')}`;
  return `
  <section class="card ex ${done === e.sets.length ? 'complete' : ''}" id="ex-${ei}">
    <div class="ex-head"><h2><span class="lbl-badge">${esc(e.label || '')}</span>${esc(e.name)}</h2>
      <span class="row" style="gap:8px;flex-wrap:nowrap"><span class="muted small num">${done}/${e.sets.length} ${done === e.sets.length ? '✅' : ''}</span>
      ${done < e.sets.length ? `<button class="icon-btn" data-a="sess-swap-open" data-ei="${ei}" aria-label="Remplacer cet exercice">⇄</button>` : ''}</span></div>
    ${e.swappedFrom ? `<div class="muted small">⇄ remplace ${esc(e.swappedFrom)}</div>` : ''}
    ${ui.swapEntry === ei ? sessionSwapPanel(e, ei) : ''}
    ${e.note ? `<div class="muted small">💬 ${esc(e.note)}</div>` : ''}
    <div class="hint ${t.kind}">${esc(t.msg)} <button class="link small" data-a="entry-why" data-ei="${ei}">${e.showWhy ? 'Masquer' : 'Pourquoi ?'}</button>
      ${e.showWhy ? whyHtml(t) : ''}</div>
    ${e.suggest ? `<div class="hint up row between" style="flex-wrap:nowrap"><span>💡 ${esc(e.suggest.msg)}</span>
      <span class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn sm primary" data-a="apply-sug" data-ei="${ei}">Appliquer</button>
      <button class="icon-btn" data-a="dismiss-sug" data-ei="${ei}" aria-label="Ignorer">✕</button></span></div>` : ''}
    <div class="muted small">${ex ? `Fourchette ${ex.repMin}–${ex.repMax} reps${science() && Number.isFinite(t.rir) ? ` · cible ${t.rir} RIR` : ''} · repos ${e.rest ? mmssRest(e.rest) : 'enchaîne'} · ` : ''}${esc(lastLabel(e))}</div>
    <div class="tools">
      ${wu.length ? `<button class="link" data-a="warmup" data-ei="${ei}">${e.showWarmup ? 'Masquer' : 'Échauffement'}</button>` : ''}
      <span class="plates">${ex && ex.bw ? (state.settings.bodyWeight ? `Lesté · poids du corps ${fmt(state.settings.bodyWeight)} kg pris en compte` : '⚠️ Renseigne ton poids de corps (onglet Plus)') : esc(platesLabel(w))}</span>
    </div>
    ${e.showWarmup && wu.length ? `<div class="warmup">${wu.map(([ww, r]) => `<div><span>${fmt(ww)} kg × ${r}</span><span class="muted">${esc(platesLabel(ww))}</span></div>`).join('')}</div>` : ''}
    <div class="sets ${rir ? 'with-rir' : ''}">
      <div class="set-row head"><span></span><span>${ex && ex.bw ? 'lest kg' : 'kg'}</span><span>reps</span>${rir ? '<span>RIR</span>' : ''}<span></span></div>
      ${e.sets.some((s) => s.fail) ? `<div class="hint ${e.calib ? 'reps' : 'retry'} small">${e.calib
        ? `🎯 <b>Calibration du RIR</b> : à la dernière série, arrivé à ${e.sets[e.sets.length - 1].at} reps, estime combien tu pourrais encore en faire (colonne RIR), puis continue jusqu'à l'échec et note le total. L'app apprend ainsi à corriger tes RIR.`
        : `🔥 Dernière série à l'échec. Arrivé à ${e.sets[e.sets.length - 1].at} reps, estime ton RIR (optionnel, ça calibre l'app), puis continue jusqu'à l'échec et note le total.`}</div>` : ''}
      ${e.sets.map((s, si) => `
        <div class="set-row ${s.done ? 'done' : ''} ${s.fail ? 'fail' : ''} ${ex && s.done && s.reps < ex.repMin && !s.fail ? 'under' : ''}">
          <span class="n">${s.fail ? '🔥' : si + 1}</span>
          <input inputmode="decimal" enterkeyhint="next" aria-label="Charge série ${si + 1}" data-set="${ei}:${si}" data-f="weight" value="${s.weight ? fmt(s.weight) : ''}" placeholder="0">
          <input inputmode="numeric" enterkeyhint="done" aria-label="Reps série ${si + 1}" data-set="${ei}:${si}" data-f="reps" value="${s.fail && !s.done ? '' : s.reps}" placeholder="${s.fail ? 'total' : s.target}">
          ${s.fail ? `<select aria-label="RIR estimé à ${s.at} reps" data-set="${ei}:${si}" data-f="est" class="${Number.isFinite(s.est) ? 'set' : ''}"><option value="">à ${s.at} ?</option>${[0, 1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${s.est === n ? 'selected' : ''}>${n === 5 ? '5+' : n}</option>`).join('')}</select>`
            : rir ? `<select aria-label="Reps en réserve série ${si + 1}" data-set="${ei}:${si}" data-f="rir" class="${Number.isFinite(s.rir) ? 'set' : ''}">${rirOpts(s.rir)}</select>` : ''}
          <button class="check" data-a="toggle" data-ei="${ei}" data-si="${si}" aria-label="Valider la série ${si + 1}">✓</button>
        </div>`).join('')}
    </div>
    <div class="row" style="gap:16px"><button class="link" data-a="addset" data-ei="${ei}">+ série</button>
      ${e.sets.length > 1 ? `<button class="link" data-a="delset" data-ei="${ei}">− série</button>` : ''}
      ${rir && ei === 0 && !state.sessions.length ? '<span class="muted small">RIR = reps que tu aurais encore pu faire</span>' : ''}</div>
  </section>`;
}

function sessionSwapPanel(e, ei) {
  const alts = sessionAlternatives(ei);
  const reason = ui.swapReason || 'busy';
  return `<div class="swap" style="margin-bottom:8px">
    <div class="lbl">Pourquoi ?</div>
    <div class="chips">${[['busy', '🚧 Machine occupée'], ['pain', '🤕 Douleur'], ['other', '🔄 Envie de changer']].map(([k, v]) => `<button class="chip sm ${reason === k ? 'on' : ''}" data-a="sess-swap-reason" data-v="${k}">${v}</button>`).join('')}</div>
    ${reason === 'pain' ? '<p class="muted small" style="margin:6px 0 0">Je note la douleur sur cet exercice. Si elle revient, je le remplace dans ton programme. Douleur vive ou persistante : consulte un professionnel.</p>' : ''}
    <div class="lbl">Remplacer par</div>
    ${alts.map((x, k) => `<button class="alt" data-a="sess-swap" data-k="${k}"><b>${esc(x.def.name)}</b>${x.def.trend ? ' <span class="badge up">🧪</span>' : ''}
      <span class="muted small">${x.def.muscles.map((m) => MUSCLES[m]).join(', ')}${x.def.equip === 'bw' ? ' · poids du corps' : x.def.equip === 'db' ? ' · haltères' : ''}</span></button>`).join('') || '<p class="muted small">Pas d\'alternative connue.</p>'}
    <div class="row" style="flex-wrap:nowrap;gap:6px;margin-top:4px"><input id="sess-swap-custom" class="grow" placeholder="Autre exercice…" style="min-width:0">
      <button class="btn sm primary" data-a="sess-swap-custom">OK</button></div>
    <button class="link" data-a="sess-swap-close" style="margin-top:6px">Annuler</button>
  </div>`;
}

function viewSummary() {
  const s = state.sessions.find((x) => x.id === ui.summaryId);
  if (!s) { ui.view = 'today'; return viewToday(); }
  const day = findDay(s.dayId);
  const nSets = s.entries.reduce((n, e) => n + e.sets.length, 0);
  const prs = s.prs || [];
  const labels = day ? groupLabels(day.exercises) : [];
  return `
    <div class="summary-big">💪</div>
    <h1 style="text-align:center">${esc(s.dayName)}</h1>
    <p class="muted" style="text-align:center;margin-top:-6px">${dateLabel(s.date, { weekday: 'long', day: 'numeric', month: 'long' })}${s.deload ? ' · décharge' : ''}</p>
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
      ${day.exercises.map((ex, i) => targetRow(ex, computeTarget(ex), labels[i], `s-${ex.id}`)).join('')}
    </ul></div>` : ''}
    <button class="btn primary big" data-a="nav" data-v="today">OK</button>`;
}

/* ----- Programme ----- */

function muscleBars(vol, { planned = false } = {}) {
  const max = 25;
  const T = volTarget(state.settings);
  return `<div class="mbars">${Object.keys(MUSCLES).map((m) => {
    const v = vol[m] || 0;
    const z = volumeZone(v, state.settings);
    return `<div class="mbar-row"><span>${MUSCLES[m]}</span>
      <div class="mbar"><div class="mbar-zone" style="left:${(T.min / max) * 100}%;width:${((T.max - T.min) / max) * 100}%"></div><div class="mbar-fill ${z}" style="width:${Math.min(100, (v / max) * 100)}%"></div></div>
      <span class="num small">${fmt(Math.round(v * 10) / 10)}</span></div>`;
  }).join('')}</div>
  <div class="legend"><span><i class="zone-swatch"></i>Cible ${T.label.toLowerCase()} : ${T.range} séries/sem.</span><span>${planned ? 'Principal = 1 série, secondaire = ½' : 'Séries dures (RIR ≤ 4)'}</span></div>`;
}

function viewProgram() {
  const days = state.program.days;
  const an = science() ? analyzeProgram(state.program, state.settings) : null;
  return `
    <div class="row between" style="flex-wrap:nowrap;align-items:flex-start"><div><div class="muted small">Programme actif</div><h1 style="margin-bottom:4px">${esc(state.program.name)}</h1></div>
      <button class="btn sm" data-a="nav" data-v="programs" style="flex:none">📚 Mes programmes</button></div>
    <p class="muted small" style="margin-top:0">Les séances tournent dans l'ordre. Touche un exercice pour le régler (repos, RIR, muscles, superset…).</p>
    ${an ? `<details class="card analysis" ${ui.analysisOpen === false ? '' : 'open'}>
      <summary data-a="analysis-toggle"><b>🧪 Analyse du programme</b><span class="muted small">${an.tips.filter((t) => t.level === 'warn').length ? `${an.tips.filter((t) => t.level === 'warn').length} point(s) à revoir` : 'OK'}</span></summary>
      <div class="muted small" style="margin:8px 0 4px">Volume prévu par muscle (séries/semaine, ${state.settings.daysPerWeek} séances/sem.)</div>
      ${muscleBars(an.vol, { planned: true })}
      <ul class="tips">${an.tips.map((t) => `<li class="${t.level}">${esc(t.text)}${t.refs.length ? `<div class="muted small">📚 ${t.refs.map((k) => esc(refShort(k))).join(' · ')}</div>` : ''}</li>`).join('')}</ul>
    </details>` : ''}
    ${days.map((d, di) => {
      const labels = groupLabels(d.exercises);
      return `
      <section class="card">
        <div class="row" style="flex-wrap:nowrap">
          <label class="field day-name grow"><input value="${esc(d.name)}" data-p="${di}:-1:name" aria-label="Nom de la séance"></label>
          <button class="icon-btn" data-a="day-move" data-di="${di}" data-dir="-1" aria-label="Monter">↑</button>
          <button class="icon-btn" data-a="day-move" data-di="${di}" data-dir="1" aria-label="Descendre">↓</button>
          <button class="icon-btn danger" data-a="day-del" data-di="${di}" aria-label="Supprimer la séance">✕</button>
        </div>
        ${d.exercises.map((ex, xi) => exEditor(ex, di, xi, labels[xi], d.exercises)).join('')}
        <button class="link" data-a="ex-add" data-di="${di}">+ Ajouter un exercice</button>
      </section>`;
    }).join('')}
    <button class="btn big" data-a="day-add">+ Ajouter une séance</button>`;
}

function exEditor(ex, di, xi, label, list) {
  const open = ui.openEx.has(ex.id);
  const muscles = exerciseMuscles(ex);
  const linkedPrev = xi > 0 && list[xi - 1].superset;
  const q = targetRir(ex, state.settings);
  const rest = restFor(ex);
  const inGroup = ex.superset || linkedPrev;
  const eff = effectiveRests(list, restFallback())[xi];
  const summary = `${ex.sets}×${ex.repMin}–${ex.repMax}${science() ? ` · ${q} RIR` : ''} · ${inGroup ? `repos après : ${rest ? mmssRest(rest) : 'enchaîne'}` : mmssRest(rest)}${muscles.length ? ` · ${MUSCLES[muscles[0]] || ''}` : ''}`;
  const mOpts = (sel) => `<option value="">—</option>${Object.entries(MUSCLES).map(([k, v]) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${v}</option>`).join('')}`;
  return `
  <div class="ex-edit ${ex.superset ? 'linked' : ''} ${linkedPrev ? 'linked-prev' : ''}">
    <button class="ex-sum" data-a="ex-open" data-id="${ex.id}">
      <span class="lbl-badge">${label}</span>
      <span class="grow"><b>${esc(ex.name) || '<span class="muted">Nouvel exercice</span>'}</b><br><span class="muted small">${esc(summary)}</span></span>
      <span class="muted">${open ? '▲' : '▼'}</span>
    </button>
    ${ex.superset ? '<div class="link-chip">🔗 superset avec le suivant</div>' : ''}
    ${open ? `
    <div class="ex-body">
      <label class="field name"><span>Nom</span><input value="${esc(ex.name)}" data-p="${di}:${xi}:name" placeholder="ex : Développé couché"></label>
      <div class="ex-grid">
        <label class="field"><span>Muscle</span><select data-p="${di}:${xi}:m0">${mOpts(muscles[0])}</select></label>
        <label class="field"><span>Secondaire</span><select data-p="${di}:${xi}:m1">${mOpts(muscles[1])}</select></label>
        <label class="field"><span>Type</span><select data-p="${di}:${xi}:type">
          <option value="compound" ${exerciseType(ex) === 'compound' ? 'selected' : ''}>Polyarticulaire</option>
          <option value="isolation" ${exerciseType(ex) === 'isolation' ? 'selected' : ''}>Isolation</option></select></label>
        ${field(di, xi, 'sets', 'Séries', ex.sets, 'numeric')}
        ${field(di, xi, 'repMin', 'Reps min', ex.repMin, 'numeric')}
        ${field(di, xi, 'repMax', 'Reps max', ex.repMax, 'numeric')}
        ${field(di, xi, 'increment', '+ kg', ex.increment, 'decimal')}
        ${field(di, xi, 'startWeight', 'Départ kg', ex.startWeight, 'decimal')}
        ${science() ? field(di, xi, 'rir', 'RIR cible', ex.rir ?? '', 'numeric', String(targetRir({ ...ex, rir: null }, state.settings))) : '<span></span>'}
      </div>
      <div class="field" style="margin-top:8px"><span>${inGroup ? 'Repos après cet exercice (avant le suivant du superset), en s' : 'Repos entre séries (s)'}</span>
        <div class="row" style="gap:6px">
          <input inputmode="numeric" data-p="${di}:${xi}:rest" value="${ex.rest ?? ''}" placeholder="${restAfter({ ...ex, rest: null }, restFallback())} (auto)" style="max-width:96px">
          ${(inGroup ? [0, 60, 75, 90, 120] : [60, 90, 120, 150, 180]).map((v) => `<button class="chip sm ${ex.rest === v ? 'on' : ''}" data-a="rest-set" data-di="${di}" data-xi="${xi}" data-v="${v}">${v === 0 ? 'Enchaîner' : mmssRest(v)}</button>`).join('')}
        </div>
        ${inGroup ? `<div class="muted small" style="margin-top:4px">Repos effectif entre deux séries de cet exercice : ≈ ${mmssRest(eff)} (superset compris).</div>` : ''}</div>
      <label class="row check-row"><input type="checkbox" data-p="${di}:${xi}:bw" ${ex.bw ? 'checked' : ''}> Poids du corps (lestable) : la charge saisie est le lest</label>
      ${ex.bw && !state.settings.bodyWeight ? '<div class="muted small">⚠️ Renseigne ton poids de corps dans l\'onglet Plus pour des calculs justes.</div>' : ''}
      <label class="field name" style="margin-top:8px"><span>Consigne / note</span><input value="${esc(ex.note || '')}" data-p="${di}:${xi}:note" placeholder="ex : prise serrée, tempo 3-1-1"></label>
      ${xi < list.length - 1 ? `<label class="row check-row"><input type="checkbox" data-p="${di}:${xi}:superset" ${ex.superset ? 'checked' : ''}> 🔗 Superset avec « ${esc(list[xi + 1].name || 'exercice suivant')} »</label>
        ${ex.superset ? '<div class="muted small">Alterné (A → repos → B → repos) : mets un repos sur chaque exercice. Enchaîné (A → B → repos) : « Enchaîner » sur le premier.</div>' : ''}` : ''}
      <div class="row" style="justify-content:flex-end;margin-top:8px">
        <button class="icon-btn" data-a="ex-move" data-di="${di}" data-xi="${xi}" data-dir="-1" aria-label="Monter">↑</button>
        <button class="icon-btn" data-a="ex-move" data-di="${di}" data-xi="${xi}" data-dir="1" aria-label="Descendre">↓</button>
        <button class="icon-btn danger" data-a="ex-del" data-di="${di}" data-xi="${xi}" aria-label="Supprimer l'exercice">✕</button>
      </div>
    </div>` : ''}
  </div>`;
}
function field(di, xi, key, label, val, mode, ph = '') {
  return `<label class="field"><span>${label}</span><input inputmode="${mode}" data-p="${di}:${xi}:${key}" value="${esc(val === '' || val == null ? '' : String(val).replace('.', ','))}" placeholder="${ph}"></label>`;
}

/* ----- Bibliothèque de programmes & générateur ----- */

function programSummary(p) {
  const n = p.days.reduce((a, d) => a + d.exercises.length, 0);
  const m = p.meta && p.meta.generated ? ` · 🧪 ${GOALS[p.meta.goal]?.short || ''} · ~${p.meta.duration} min` : '';
  return `${p.days.length} séance${p.days.length > 1 ? 's' : ''} · ${n} exercices${m}`;
}
function viewPrograms() {
  const cur = state.program;
  const lib = cur.library || [];
  return `<button class="link" data-a="nav" data-v="program">← Programme actif</button>
    <h1>Mes programmes</h1>
    <div class="row gap" style="margin-bottom:12px"><button class="btn primary grow" data-a="nav" data-v="generate">🧪 Générer un programme</button>
      <button class="btn" data-a="prog-new">+ Vide</button></div>
    <section class="card prog active-prog"><div class="row between"><b>${esc(cur.name)}</b><span class="badge up">Actif</span></div>
      <div class="muted small">${programSummary(cur)}</div>
      <div class="muted small" style="margin-top:4px">${cur.days.map((d) => esc(d.name)).join(' · ')}</div>
      <div class="row" style="gap:14px;margin-top:6px"><button class="link" data-a="nav" data-v="program">Modifier</button>
        <button class="link" data-a="prog-rename" data-id="${cur.id}">Renommer</button><button class="link" data-a="prog-dup" data-id="${cur.id}">Dupliquer</button></div></section>
    ${lib.map((p) => `<section class="card prog"><b>${esc(p.name)}</b>
      <div class="muted small">${programSummary(p)}</div>
      <div class="muted small" style="margin-top:4px">${p.days.map((d) => esc(d.name)).join(' · ')}</div>
      <div class="row" style="gap:14px;margin-top:6px"><button class="btn sm primary" data-a="prog-use" data-id="${p.id}">Utiliser</button>
        <button class="link" data-a="prog-rename" data-id="${p.id}">Renommer</button><button class="link" data-a="prog-dup" data-id="${p.id}">Dupliquer</button>
        <button class="link danger" data-a="prog-del" data-id="${p.id}">Supprimer</button></div></section>`).join('')}
    <p class="muted small">Ton historique est conservé quand tu changes de programme : un exercice du même nom reprend sa progression là où elle en était.</p>`;
}

function genParams() {
  if (!ui.gen) {
    const st = state.settings;
    ui.gen = { p: { goal: st.goal === 'strength' ? 'strength' : 'hypertrophy', days: Math.min(6, Math.max(2, st.daysPerWeek || 3)), duration: 60,
      level: 'intermediate', equipment: 'gym', volume: st.volumeTarget || 'optimal', variation: 'core', priorities: [], trend: true, seed: 0 }, result: null };
  }
  return ui.gen;
}
function viewGenerate() {
  const g = genParams();
  const p = g.p;
  const chips = (key, opts) => `<div class="chips">${Object.entries(opts).map(([k, v]) => `<button class="chip sm ${String(p[key]) === String(k) ? 'on' : ''}" data-a="gen-set" data-k="${key}" data-v="${k}">${v}</button>`).join('')}</div>`;
  const form = `
    <div class="card gen">
      <div class="lbl">Objectif</div>${chips('goal', Object.fromEntries(Object.entries(GOALS).map(([k, v]) => [k, v.label])))}
      <div class="lbl">Séances par semaine</div>${chips('days', { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6' })}
      <div class="lbl">Durée max par séance</div>${chips('duration', { 45: '45 min', 60: '1 h', 75: '1 h 15', 90: '1 h 30' })}
      <div class="lbl">Niveau</div>${chips('level', LEVELS)}
      <div class="lbl">Matériel</div>${chips('equipment', EQUIP)}
      <div class="lbl">Volume par muscle / semaine</div>${chips('volume', Object.fromEntries(Object.entries(VOLUME_TARGETS).map(([k, v]) => [k, `${v.label} (${v.range})`])))}
      <div class="lbl">Variation entre les séances</div>${chips('variation', VARIATIONS)}
      <p class="muted small" style="margin:4px 0 0">${{ core: 'Le squat, le développé couché, etc. reviennent sous la même forme : plus de pratique sur chaque geste, et des charges recalculées plus souvent. Les accessoires changent.', same: 'Séances identiques : fréquence maximale sur chaque exercice, idéal pour progresser vite sur les grands mouvements.', varied: 'Chaque séance a ses propres variantes : plus d\'angles différents, mais chaque geste revient moins souvent.' }[p.variation || 'core']}</p>
      <div class="lbl">Muscles prioritaires <span class="muted">(optionnel)</span></div>
      <div class="chips">${Object.entries(MUSCLES).map(([k, v]) => `<button class="chip sm ${p.priorities.includes(k) ? 'on' : ''}" data-a="gen-prio" data-v="${k}">${v}</button>`).join('')}</div>
      <label class="row check-row"><input type="checkbox" id="gen-trend" ${p.trend ? 'checked' : ''}> Privilégier les exercices science-based récents (position étirée…)</label>
      <button class="btn primary big" data-a="gen-run">🧪 Générer</button>
    </div>`;
  let preview = '';
  if (g.result) {
    const { program, notes } = g.result;
    const an = analyzeProgram(program, { daysPerWeek: p.days, goal: p.goal === 'strength' ? 'strength' : 'hypertrophy', volumeTarget: p.volume });
    const prev = state.settings;
    state.settings = { ...prev, volumeTarget: p.volume };
    const bars = muscleBars(an.vol, { planned: true });
    state.settings = prev;
    preview = `<h2 id="gen-result" style="margin:18px 0 8px">${esc(program.name)}</h2>
      ${program.days.map((d) => {
        const labels = groupLabels(d.exercises);
        return `<section class="card"><div class="row between"><b>${esc(d.name)}</b><span class="muted small">~${estimateMinutes(d.exercises)} min</span></div>
          <ul class="gen-list">${d.exercises.map((e, i) => {
            const di = program.days.indexOf(d);
            const open = ui.genSwap && ui.genSwap.di === di && ui.genSwap.xi === i;
            const def = findDef(e.name);
            return `<li class="${open ? 'open' : ''}"><span class="lbl-badge">${labels[i]}</span><span class="grow"><b>${esc(e.name)}</b>${def && def.trend ? ' <span class="badge up">🧪</span>' : ''}
            <span class="muted small">${e.sets}×${e.repMin}–${e.repMax} · ${e.superset ? `repos ${mmssRest(e.rest)} puis ${esc(d.exercises[i + 1]?.name || '')}` : mmssRest(e.rest)}</span>
            <br><span class="muted small">${esc(e.note)}</span>
            ${open ? swapPanel(e, d) : ''}</span>
            ${open ? '' : `<button class="btn sm" data-a="gen-swap-open" data-di="${di}" data-xi="${i}">Changer</button>`}</li>`;
          }).join('')}</ul></section>`;
      }).join('')}
      <div class="card"><div class="muted small" style="margin-bottom:6px">Volume prévu par muscle (séries/semaine)</div>${bars}</div>
      <h3>Pourquoi ce programme</h3>
      <div class="card">${tipsList(notes.map((n) => ({ level: 'info', text: n.text, refs: n.refs })))}</div>
      <div class="row gap" style="margin-bottom:8px"><button class="btn primary grow" data-a="gen-save" data-use="1">✅ Utiliser ce programme</button></div>
      <div class="row gap"><button class="btn grow" data-a="gen-save">Enregistrer sans l'activer</button><button class="btn grow" data-a="gen-again">🔄 Autre variante</button></div>`;
  }
  return `<button class="link" data-a="nav" data-v="programs">← Mes programmes</button>
    <h1>🧪 Générateur</h1>
    <p class="muted small" style="margin-top:-6px">Choisis tes critères : le programme est construit à partir des recommandations de la recherche (fréquence, volume, fourchettes de reps, exercices), puis reste entièrement modifiable.</p>
    ${form}${preview}`;
}

function swapPanel(e, d) {
  const alts = alternativesFor(e, genParams().p, d.exercises);
  const same = alts.filter((a) => a.sameMove);
  const other = alts.filter((a) => !a.sameMove);
  const item = (a, k) => `<button class="alt" data-a="gen-swap" data-k="${k}"><b>${esc(a.def.name)}</b>${a.def.trend ? ' <span class="badge up">🧪 science-based</span>' : ''}
      <span class="muted small">${a.def.muscles.map((m) => MUSCLES[m]).join(', ')}${a.def.equip === 'bw' ? ' · poids du corps' : a.def.equip === 'db' ? ' · haltères' : ''}</span>
      ${a.def.note ? `<span class="muted small">${esc(a.def.note)}</span>` : ''}</button>`;
  let k = 0;
  return `<div class="swap">
    ${same.length ? `<div class="lbl">Même mouvement</div>${same.map((a) => item(a, k++)).join('')}` : ''}
    ${other.length ? `<div class="lbl">Autres exercices pour ${esc(MUSCLES[e.muscles[0]] || 'ce muscle')}</div>${other.map((a) => item(a, k++)).join('')}` : ''}
    ${!alts.length ? '<p class="muted small">Pas d\'alternative dans la base avec ton matériel.</p>' : ''}
    <div class="lbl">Ou un exercice de ton choix</div>
    <div class="row" style="flex-wrap:nowrap;gap:6px"><input id="swap-custom" class="grow" placeholder="ex : Développé Larsen" style="min-width:0">
      <button class="btn sm primary" data-a="gen-swap-custom">OK</button></div>
    <div class="row" style="gap:14px;margin-top:8px"><button class="link" data-a="gen-swap-close">Annuler</button>
      <button class="link danger" data-a="gen-remove">Retirer cet exercice</button></div>
  </div>`;
}
function applyGenChange() {
  const g = genParams();
  const prog = g.result.program;
  for (const d of prog.days) if (d.exercises.length) d.exercises[d.exercises.length - 1].superset = false;
  const tn = trendNote(prog);
  g.result.notes = g.result.notes.filter((n) => n.kind !== 'trend');
  if (tn) g.result.notes.splice(Math.min(3, g.result.notes.length), 0, tn);
  ui.genSwap = null;
  render();
}

function cloneProgram(p, name) {
  const c = JSON.parse(JSON.stringify(p));
  delete c.library;
  c.id = uid(); c.name = name || `${p.name} (copie)`;
  c.days.forEach((d) => { d.id = uid(); d.exercises.forEach((e) => { e.id = uid(); }); });
  return c;
}
function activateProgram(id) {
  if (state.active) { toast('Termine ou abandonne la séance en cours avant de changer de programme'); return false; }
  const lib = state.program.library || [];
  const next = lib.find((p) => p.id === id);
  if (!next) return false;
  const { library, ...cur } = state.program;
  state.program = { ...next, library: [...lib.filter((p) => p.id !== id), cur] };
  migrateProgram(state.program);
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

/* ----- Historique ----- */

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
        <summary><span><b>${esc(s.dayName)}</b>${s.deload ? ' <span class="badge deload">décharge</span>' : ''}<br><span class="muted small">${dateLabel(s.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span></span>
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
  return list.map((x) => `<button class="list-btn" data-a="ex-hist" data-name="${esc(x.name)}"><span>${esc(x.name)}<br><span class="muted small">${x.count} séance${x.count > 1 ? 's' : ''}</span></span>
    <span class="muted small num" style="text-align:right">${x.best ? `1RM est.<br><b>${fmt(Math.round(x.best))} kg</b>` : ''}</span></button>`).join('');
}
function viewExercise(name) {
  const pts = [];
  for (const s of state.sessions) for (const e of s.entries) if (norm(e.name) === norm(name)) {
    pts.push({ t: s.date, top: topWeight(e), rm: entryBest(e), sets: e.sets, deload: s.deload });
  }
  const best = pts.reduce((b, p) => (p.rm > (b?.rm || 0) ? p : b), null);
  const bestW = pts.reduce((b, p) => (p.top > (b?.top || 0) ? p : b), null);
  let ex = null;
  for (const d of state.program.days) for (const x of d.exercises) if (norm(x.name) === norm(name)) ex = ex || x;
  const tr = ex ? exerciseTrend(withOffset(exHistory(ex.id, { includeDeload: false }), bwOffset(ex)), targetRir(ex, state.settings)) : null;
  const trTxt = tr ? (tr.plateauWeeks ? `⚠️ Plateau depuis ${tr.plateauWeeks} semaines` : tr.trend === 'up' ? '📈 En progression' : tr.trend === 'down' ? '📉 En baisse (fatigue ?)' : '➡️ Stable') : '';
  return `
    <button class="link" data-a="ex-back">← Tous les exercices</button>
    <h2 style="margin:6px 0 4px;font-size:1.3rem">${esc(name)}</h2>
    ${trTxt ? `<div class="muted small" style="margin-bottom:10px">${trTxt}</div>` : '<div style="height:8px"></div>'}
    <div class="kpis">
      <div class="kpi"><div class="v">${best && best.rm ? fmt(Math.round(best.rm * 10) / 10) : '—'}</div><div class="k">1RM estimé max (kg)</div></div>
      <div class="kpi"><div class="v">${bestW && bestW.top ? fmt(bestW.top) : '—'}</div><div class="k">Charge max (kg)</div></div>
    </div>
    ${pts.length >= 2 ? `<div class="card">${lineChart(pts.map((p) => ({ x: p.t, y1: p.rm, y2: p.top })))}
      <div class="legend"><span><i style="background:var(--accent)"></i>1RM estimé</span><span><i style="background:var(--good)"></i>Charge de travail</span></div></div>`
      : '<p class="muted small">Le graphique apparaît à partir de 2 séances.</p>'}
    <div class="card"><ul class="hist-sets" style="margin:0">
      ${[...pts].reverse().map((p) => `<li style="border:0;padding:4px 0"><span class="muted small">${dateLabel(p.t)}${p.deload ? ' (décharge)' : ''}</span> — <span class="num">${esc(setsLabel(p.sets))}</span></li>`).join('')}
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

/* ----- Stats ----- */

const r1 = (x) => fmt(Math.round(x * 10) / 10);

/** Bilan automatique des 7 derniers jours. */
function weeklyReport() {
  const now = Date.now();
  const st = state.settings;
  if (!state.sessions.length) return [];
  const week = state.sessions.filter((s) => s.date >= now - WEEK && !s.deload);
  const items = [];
  const target = st.daysPerWeek || 3;
  items.push({ level: week.length >= target ? 'good' : week.length ? 'info' : 'warn',
    text: `${week.length} séance${week.length > 1 ? 's' : ''} sur ${target} prévue${target > 1 ? 's' : ''} ces 7 derniers jours.${week.length >= target ? ' Régularité au top 💪' : ''}` });

  if (science() && week.length) {
    const vol = volumeByMuscle(week.flatMap((s) => s.entries), (e) => findEx(e.exId));
    const planned = plannedVolume(state.program, target).vol;
    const relevant = MAJOR_MUSCLES.filter((m) => planned[m] > 0);
    const T = volTarget(st);
    const low = relevant.filter((m) => vol[m] < T.min);
    const high = relevant.filter((m) => vol[m] > T.max + 2);
    if (relevant.length) {
      items.push({ level: low.length ? 'warn' : 'good', refs: st.volumeTarget === 'efficient' ? ['iversen2021', 'pelland2024'] : ['schoenfeld2017vol', 'pelland2024'],
        text: low.length ? `Sous ta cible (${T.range} séries dures) cette semaine : ${low.map((m) => `${MUSCLES[m]} ${r1(vol[m])}`).join(' · ')}.`
          : `Tous les muscles de ton programme sont dans ta cible de ${T.range} séries dures. 👌${high.length ? ` (${high.map((m) => MUSCLES[m]).join(', ')} au-dessus : gains marginaux.)` : ''}` });
    }

    let total = 0; let logged = 0; const diffs = [];
    for (const s of week) for (const e of s.entries) {
      const ex = findEx(e.exId);
      for (const set of e.sets) {
        if (set.fail) continue; // échec volontaire : pas une erreur de calibrage
        total++;
        if (Number.isFinite(set.rir)) { logged++; if (ex) diffs.push(setRir(set, 0) - targetRir(ex, st)); }
      }
    }
    if (total && logged / total < 0.5) {
      items.push({ level: 'info', refs: ['zourdos2016'], text: `RIR noté sur ${Math.round((logged / total) * 100)} % des séries seulement. Plus tu le notes, plus les charges proposées sont justes.` });
    } else if (diffs.length) {
      const d = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      if (d < -0.75) items.push({ level: 'warn', refs: ['robinson2024'], text: `Tu finis en moyenne ${r1(-d)} rep plus près de l'échec que la cible. Ça augmente la fatigue sans gain de force supplémentaire : garde un peu de marge.` });
      else if (d > 1) items.push({ level: 'warn', refs: ['refalo2023'], text: `Tu gardes en moyenne ${r1(d)} rep de marge de plus que la cible. Rapproche-toi de l'échec : c'est là que se fait le stimulus.` });
      else items.push({ level: 'good', refs: ['refalo2023'], text: `Effort bien calibré : en moyenne ${d >= 0 ? '+' : ''}${r1(d)} rep par rapport au RIR cible.` });
    }
  }

  // Progression sur 4 semaines (1RM estimé, meilleure séance de chaque période)
  const changes = [];
  for (const d of state.program.days) for (const ex of d.exercises) {
    const h = exHistory(ex.id, { includeDeload: false });
    const best = (a, b) => Math.max(0, ...h.filter((x) => x.session.date >= a && x.session.date < b).map((x) => entryBest(x.entry)));
    const cur = best(now - 4 * WEEK, now + 1);
    const prev = best(now - 8 * WEEK, now - 4 * WEEK);
    if (cur > 0 && prev > 0) changes.push({ name: ex.name, pct: (cur / prev - 1) * 100 });
  }
  if (changes.length) {
    changes.sort((a, b) => b.pct - a.pct);
    const ups = changes.filter((c) => c.pct >= 1).slice(0, 3);
    const downs = changes.filter((c) => c.pct <= -3);
    if (ups.length) items.push({ level: 'good', text: `📈 Sur 4 semaines : ${ups.map((c) => `${c.name} +${r1(c.pct)} %`).join(' · ')} (1RM estimé).` });
    if (downs.length) items.push({ level: 'warn', text: `📉 En baisse sur 4 semaines : ${downs.map((c) => `${c.name} ${r1(c.pct)} %`).join(' · ')}. Sommeil, récupération, ou décharge à prévoir ?`, refs: ['bell2023'] });
    if (!ups.length && !downs.length) items.push({ level: 'info', text: 'Performances stables sur 4 semaines.' });
  }
  const prs = week.reduce((n, s) => n + (s.prs || []).length, 0);
  if (prs) items.push({ level: 'good', text: `🏆 ${prs} record${prs > 1 ? 's' : ''} battu${prs > 1 ? 's' : ''} cette semaine.` });
  return items;
}

function tipsList(items) {
  return `<ul class="tips">${items.map((t) => `<li class="${t.level}">${esc(t.text)}${t.refs && t.refs.length ? `<div class="muted small">📚 ${t.refs.map((k) => esc(refShort(k))).join(' · ')}</div>` : ''}</li>`).join('')}</ul>`;
}

function goalPoints(name) {
  const pts = [];
  for (const s of state.sessions) for (const e of s.entries) if (norm(e.name) === norm(name) && !s.deload) {
    const v = entryBest(e); if (v > 0) pts.push({ t: s.date, v });
  }
  return pts;
}
function goalsCard() {
  const goals = state.settings.goals || [];
  const names = [...new Set(state.program.days.flatMap((d) => d.exercises).filter((ex) => ex.increment > 0 && ex.name).map((ex) => ex.name))];
  const rows = goals.map((g) => {
    const pr = projectGoal(goalPoints(g.name), g.target);
    const pct = Math.min(100, (pr.current / g.target) * 100 || 0);
    let txt;
    if (pr.reached) txt = '✅ Objectif atteint ! Fixe-toi le suivant.';
    else if (pr.notEnough) txt = 'Projection disponible après 3 séances sur au moins 10 jours.';
    else if (pr.stalled) txt = 'Pas de progression sur les 8 dernières semaines : change de variante ou de fourchette de reps pour relancer.';
    else txt = pr.days > 365 ? `Plus d'un an au rythme actuel (+${r1(pr.slopePerWeek)} kg/sem.).`
      : `≈ ${dateLabel(pr.eta, { day: 'numeric', month: 'long', year: pr.days > 300 ? 'numeric' : undefined })} (dans ${Math.max(1, Math.round(pr.days / 7))} sem.) · +${r1(pr.slopePerWeek)} kg/sem.`;
    return `<div class="goal"><div class="row between"><b>${esc(g.name)} → ${fmt(g.target)} kg</b>
        <button class="icon-btn danger" data-a="goal-del" data-id="${g.id}" aria-label="Supprimer l'objectif">✕</button></div>
      <div class="mbar" style="margin:6px 0"><div class="mbar-fill good" style="width:${pct}%"></div></div>
      <div class="small"><span class="num">${pr.current ? `${r1(pr.current)} kg` : '—'}</span> / ${fmt(g.target)} kg (1RM estimé)</div>
      <div class="muted small">${esc(txt)}</div></div>`;
  }).join('');
  const form = ui.goalForm ? `<div class="goal-form"><div class="ex-grid" style="grid-template-columns:2fr 1fr">
      <label class="field"><span>Exercice</span><select id="goal-ex">${names.map((n) => `<option>${esc(n)}</option>`).join('')}</select></label>
      <label class="field"><span>1RM visé (kg)</span><input id="goal-target" inputmode="decimal" placeholder="ex : 100"></label></div>
      <div class="row gap" style="margin-top:8px"><button class="btn sm primary" data-a="goal-add">Ajouter</button><button class="link" data-a="goal-form">Annuler</button></div></div>`
    : `<button class="link" data-a="goal-form">+ Ajouter un objectif</button>`;
  return `<h3>🎯 Objectifs</h3><div class="card">${rows || '<p class="muted small" style="margin-top:0">Fixe un objectif de force (ex. développé couché à 100 kg de 1RM estimé) : l\'app projette la date d\'atteinte d\'après ta progression réelle.</p>'}
    ${names.length ? form : ''}
    ${goals.length ? '<p class="muted small" style="margin-bottom:0">Projection linéaire sur tes 8 dernières semaines. Elle est souvent optimiste à long terme, car la progression ralentit avec l\'expérience.</p>' : ''}</div>`;
}

function viewStats() {
  const ss = state.sessions;
  const now = Date.now();
  const wk = startOfWeek(now);
  const thisWeek = ss.filter((s) => s.date >= wk).length;
  const weeks = new Set(ss.map((s) => startOfWeek(s.date)));
  let streak = 0; let w = wk;
  if (!weeks.has(w)) w -= WEEK; // la semaine en cours ne casse pas la série
  while (weeks.has(w)) { streak++; w = startOfWeek(w - 3 * DAY); }
  const totalVol = volume(ss.flatMap((s) => s.entries));
  const prCount = ss.reduce((n, s) => n + (s.prs || []).length, 0);

  const recent = ss.filter((s) => s.date >= now - WEEK).flatMap((s) => s.entries);
  const vol7 = volumeByMuscle(recent, (e) => findEx(e.exId));

  const done = new Set(ss.map((s) => dayKey(s.date)));
  const startHeat = wk - 11 * WEEK;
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

  const bars = [];
  for (let i = 7; i >= 0; i--) {
    const a = wk - i * WEEK, b = a + WEEK;
    bars.push({ t: a, v: volume(ss.filter((s) => s.date >= a && s.date < b).flatMap((s) => s.entries)) });
  }
  const maxV = Math.max(1, ...bars.map((b) => b.v));
  const W = 320, H = 130, bw = W / bars.length;
  const barSvg = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Volume par semaine">
    ${bars.map((b, i) => { const h = (b.v / maxV) * (H - 34); return `<rect class="bar" x="${i * bw + 4}" y="${H - 18 - h}" width="${bw - 8}" height="${Math.max(h, b.v ? 2 : 0)}" rx="3"/>
      ${b.v ? `<text class="axis" x="${i * bw + bw / 2}" y="${H - 22 - h}" text-anchor="middle">${b.v >= 1000 ? fmt(Math.round(b.v / 100) / 10) + 't' : Math.round(b.v)}</text>` : ''}
      <text class="axis" x="${i * bw + bw / 2}" y="${H - 5}" text-anchor="middle">${dateLabel(b.t, { day: 'numeric', month: 'numeric' })}</text>`; }).join('')}
  </svg>`;

  const report = weeklyReport();
  return `<h1>Stats</h1>
    ${report.length ? `<h3>🧠 Bilan de la semaine</h3><div class="card">${tipsList(report)}</div>` : ''}
    ${goalsCard()}
    <h3>Chiffres clés</h3>
    <div class="kpis">
      <div class="kpi"><div class="v">${thisWeek}</div><div class="k">Séances cette semaine</div></div>
      <div class="kpi"><div class="v">${streak} 🔥</div><div class="k">Semaines d'affilée</div></div>
      <div class="kpi"><div class="v">${ss.length}</div><div class="k">Séances au total</div></div>
      <div class="kpi"><div class="v">${prCount}</div><div class="k">Records battus</div></div>
    </div>
    <h3>Séries par muscle · 7 derniers jours</h3>
    <div class="card">${muscleBars(vol7)}
      <p class="muted small" style="margin-bottom:0">Chaque série en plus rapporte un peu moins que la précédente : ~5 séries par muscle donnent déjà une bonne partie des gains (meilleur rapport efficacité/temps), 10 à 20 donnent plus de croissance au total. Change ta cible dans Plus.
      📚 ${esc(refShort('schoenfeld2017vol'))} · ${esc(refShort('pelland2024'))} · ${esc(refShort('iversen2021'))}</p></div>
    <h3>Assiduité (12 semaines)</h3>
    <div class="card"><div class="heat">${cols}</div><div class="legend"><span>Lun → Dim, de haut en bas</span></div></div>
    <h3>Volume par semaine (kg soulevés)</h3>
    <div class="card">${barSvg}</div>
    <p class="muted small">Volume total : ${fmt(Math.round(totalVol))} kg</p>`;
}

/* ----- Plus / réglages ----- */

function viewMore() {
  const st = state.settings;
  const calcW = num(ui.calcWeight, 0);
  const dl = st.deload;
  return `<h1>Plus</h1>
    ${viewAccount()}
    <h3>Recommandations</h3>
    <div class="card">
      <div class="lbl">Moteur de progression</div>
      <div class="chips"><button class="chip ${science() ? 'on' : ''}" data-a="set-opt" data-k="engine" data-v="science">🧪 Science-based</button>
        <button class="chip ${!science() ? 'on' : ''}" data-a="set-opt" data-k="engine" data-v="classic">Classique</button></div>
      <p class="muted small">${science()
        ? 'Charges calculées à partir de ton RIR et de ton 1RM estimé, ajustement pendant la séance, analyse du volume par muscle, détection de la fatigue et des plateaux.'
        : 'Double progression simple : +1 rep par séance, puis + incrément fixe, deload après plusieurs échecs.'}
        <button class="link small" data-a="nav" data-v="science">Comment ça marche ?</button></p>
      ${science() ? `<div class="lbl" style="margin-top:10px">Objectif</div>
      <div class="chips"><button class="chip ${st.goal !== 'strength' ? 'on' : ''}" data-a="set-opt" data-k="goal" data-v="hypertrophy">💪 Muscle (hypertrophie)</button>
        <button class="chip ${st.goal === 'strength' ? 'on' : ''}" data-a="set-opt" data-k="goal" data-v="strength">🏋️ Force</button></div>` : ''}
      <div class="ex-grid" style="grid-template-columns:1fr 1fr;margin-top:12px">
        ${setField('daysPerWeek', 'Séances / semaine', st.daysPerWeek)}
        ${science() ? '<span></span>' : setField('rest', 'Repos par défaut (s)', st.rest)}
        ${science() ? '' : setField('deloadAfter', 'Deload après N échecs', st.deloadAfter)}
        ${science() ? '' : setField('deloadPct', 'Deload (%)', st.deloadPct)}
      </div>
      ${science() ? `<div class="lbl" style="margin-top:12px">Cible de volume (séries dures / muscle / semaine)</div>
      <div class="chips">${Object.entries(VOLUME_TARGETS).map(([k, v]) => `<button class="chip ${(st.volumeTarget || 'optimal') === k ? 'on' : ''}" data-a="set-opt" data-k="volumeTarget" data-v="${k}">${v.label} · ${v.range}</button>`).join('')}</div>
      <p class="muted small">${{ efficient: 'Meilleur rapport gains / temps / fatigue : chaque série compte beaucoup, idéal si tu as peu de temps ou récupères mal.', optimal: 'Plus de croissance au total : les gains continuent d\'augmenter jusqu\'à ~20 séries, de moins en moins vite.', high: 'Pour pratiquants avancés qui récupèrent bien. Surveille la fatigue (l\'app proposera des décharges).' }[st.volumeTarget || 'optimal']}</p>` : ''}
      ${science() ? failureSettings() : ''}
      <div class="ex-grid" style="grid-template-columns:1fr 1fr;margin-top:8px">${setField('bodyWeight', 'Poids de corps (kg)', st.bodyWeight ?? '')}<span class="muted small" style="align-self:end">Pour les exercices lestés (tractions, dips, pompes).</span></div>
      <label class="row check-row"><input type="checkbox" data-s="logRir" ${st.logRir ? 'checked' : ''}> Noter le RIR à chaque série${science() ? ' (recommandé)' : ''}</label>
      ${science() ? `<div style="margin-top:12px">${dl && dl.left > 0
        ? `<span class="small">🧘 Décharge en cours (${dl.left} séance${dl.left > 1 ? 's' : ''})</span> <button class="link small" data-a="deload-stop">Arrêter</button>`
        : '<button class="btn sm" data-a="deload-start">🧘 Lancer une décharge maintenant</button>'}</div>` : ''}
    </div>
    <h3>Calculateur de disques</h3>
    <div class="card">
      <label class="field"><span>Charge totale (kg)</span><input id="calc" inputmode="decimal" value="${esc(ui.calcWeight)}" placeholder="ex : 82,5"></label>
      <p id="calc-out" style="margin:10px 0 0;font-weight:600">${calcW ? esc(platesLabel(calcW)) : '<span class="muted">Barre de ' + fmt(st.barWeight) + ' kg</span>'}</p>
    </div>
    <h3>Matériel & minuteur</h3>
    <div class="card">
      <div class="ex-grid" style="grid-template-columns:1fr 1fr;margin:0">
        ${setField('barWeight', 'Barre (kg)', st.barWeight)}
      </div>
      <label class="field" style="margin-top:8px"><span>Disques disponibles (kg, séparés par des espaces)</span>
        <input data-s="plates" value="${esc(st.plates.map(fmt).join(' '))}" style="text-align:left"></label>
      <label class="row check-row"><input type="checkbox" data-s="sound" ${st.sound ? 'checked' : ''}> Son à la fin du repos</label>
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

function viewScience() {
  const sec = (title, body, refs) => `<section class="card"><h2>${title}</h2><p>${body}</p>${refs ? `<div class="muted small">📚 ${refs.map((k) => esc(refShort(k))).join(' · ')}</div>` : ''}</section>`;
  return `<button class="link" data-a="nav" data-v="more">← Retour</button>
    <h1>🧪 Le mode science-based</h1>
    <p class="muted">Chaque recommandation de l'app suit une règle tirée de la recherche en sciences du sport. Touche « Pourquoi ? » sur un exercice pour voir le raisonnement.</p>
    ${sec('1. Mesurer l\'effort : le RIR', 'Après chaque série, note combien de répétitions tu aurais encore pu faire (Reps In Reserve). 0 = échec, 2 = il en restait deux. Cette échelle est fiable, surtout près de l\'échec, et c\'est elle qui permet à l\'app de savoir si une charge était trop facile ou trop dure.', ['zourdos2016', 'helms2016'])}
    ${sec('2. S\'arrêter près de l\'échec, sans y aller à chaque série', 'Pour l\'hypertrophie, les séries efficaces finissent à environ 0–3 RIR. Aller systématiquement à l\'échec n\'apporte pas plus de force et augmente la fatigue. Cibles par défaut : 2 RIR sur les polyarticulaires (3 en objectif force), 1 RIR sur l\'isolation. Modifiables par exercice.', ['refalo2023', 'robinson2024'])}
    ${sec('3. Une charge calculée, pas devinée', 'L\'app estime ton 1RM à chaque séance avec la formule d\'Epley, en comptant les reps en réserve : charge × (1 + (reps + RIR) / 30). Elle lisse l\'estimation sur tes 3 dernières séances pour éviter de réagir à une mauvaise journée, puis en déduit la charge qui te fera finir à ton RIR cible. Les hausses sont plafonnées à +10 % par séance.', ['epley1985', 'helms2016'])}
    ${sec('4. Double progression autorégulée', 'À charge égale, tu ajoutes des reps (+2 si tu avais de la marge). Arrivé en haut de la fourchette, la charge monte de la quantité calculée. Si c\'est trop dur deux fois de suite, la charge est recalée sur ton niveau réel au lieu de t\'acharner.', ['helms2016'])}
    ${sec('5. Ajustement pendant la séance', 'Si ta première série est beaucoup plus facile (RIR ≥ cible + 2) ou beaucoup plus dure que prévu, l\'app te propose immédiatement une nouvelle charge pour les séries suivantes. C\'est l\'autorégulation : tenir compte de ta forme du jour.', ['helms2016', 'zourdos2016'])}
    ${sec('6. Volume par muscle', 'Le gain musculaire augmente avec le nombre de séries dures par semaine : au moins 10 séries par muscle donnent de meilleurs résultats, avec des rendements décroissants au-delà d\'environ 20. L\'app compte 1 série pour le muscle principal et ½ pour les secondaires (ex. triceps au développé couché).', ['schoenfeld2017vol', 'pelland2024'])}
    ${sec('7. Fréquence', 'À volume égal, travailler un muscle au moins 2 fois par semaine permet de répartir les séries et de garder des séries de meilleure qualité. L\'analyse du programme te le signale.', ['schoenfeld2016freq', 'pelland2024'])}
    ${sec('8. Repos entre séries et supersets', '2 à 3 minutes sur les polyarticulaires préservent la performance des séries suivantes, et donc le volume total. Par défaut : 2:30 sur les polyarticulaires, 1:30 sur l\'isolation. En superset, chaque exercice a son « repos après » : alterné (A → 1:15 → B → 1:15 → A) ou enchaîné (A → B → repos). L\'app calcule le repos effectif entre deux séries du même exercice, qui est celui qui compte pour la performance, et gagne du temps sans réduire le volume.', ['schoenfeld2016rest', 'singer2024', 'weakley2017'])}
    ${sec('9. Charges lourdes ou légères ?', 'Pour la masse musculaire, de ~6 à 30 reps fonctionnent si l\'on finit proche de l\'échec. Pour la force maximale, les charges lourdes (≤ 6–8 reps) sont supérieures. Ton objectif (Muscle / Force) ajuste les cibles et l\'analyse.', ['schoenfeld2017load'])}
    ${sec('10. Fatigue, plateaux et décharge', 'Quand ta performance baisse sur plusieurs exercices, ou après 6 semaines ou plus avec beaucoup de stagnation, l\'app propose une décharge : moitié des séries, −10 % de charge, RIR plus élevé. Un exercice sans record depuis 3 semaines est signalé « Plateau ».', ['bell2023'])}
    ${sec('11. Séance en temps limité', 'Pressé ? Choisis 30, 45, 60 ou 75 min. L\'app garde l\'intensité (les charges) et retire des séries en commençant par l\'isolation, sans descendre sous 2 séries sur les polyarticulaires. Réduire temporairement le volume en gardant la charge suffit à conserver ses acquis. La durée estimée se calibre sur la durée réelle de tes séances.', ['bickel2011'])}
    ${sec('12. Bilan et objectifs', 'Chaque semaine, l\'app analyse ta régularité, ton volume par muscle, la justesse de ton effort (RIR réel comparé à la cible) et ta progression sur 4 semaines. Pour un objectif de force, elle projette une date d\'atteinte à partir de la tendance de ton 1RM estimé sur 8 semaines.', ['schoenfeld2017vol', 'refalo2023'])}
    ${sec('13. Fréquence par muscle et par mouvement', 'Deux fréquences comptent. Par muscle, au moins 2 fois par semaine permet de répartir le volume. Par mouvement, la force est spécifique au geste : refaire le même squat ou le même développé couché plusieurs fois par semaine fait davantage progresser dessus, et donne à l\'app plus de données pour ajuster tes charges. Le générateur garde donc par défaut un socle de mouvements identiques et ne fait varier que les accessoires, ce qui suffit à travailler les muscles sous d\'autres angles.', ['grgic2018', 'schoenfeld2016freq', 'kassiano2022'])}
    ${sec('14. Échec et calibration du RIR', 'Aller à l\'échec sur la dernière série est compatible avec l\'app : cette série est comptée comme volontaire et ne fait pas baisser tes charges. Elle sert même à mesurer ton 1RM plus précisément. On se trompe tous un peu sur son RIR, surtout loin de l\'échec. En estimant ton RIR puis en continuant jusqu\'à l\'échec, l\'app mesure ton écart personnel et corrige tous ses calculs.', ['halperin2022', 'robinson2024'])}
    <section class="card"><h2>Références</h2><ol class="ref-list">${Object.values(REFS).map((r) => `<li>${esc(r)}</li>`).join('')}</ol>
      <p class="muted small">Ces règles sont des moyennes issues d'études ; écoute aussi tes sensations, et en cas de douleur, consulte un professionnel.</p></section>`;
}

function failureSettings() {
  const st = state.settings;
  const info = rirBiasInfo();
  const biasTxt = !info.n ? 'Pas encore de mesure.'
    : info.n < 2 ? '1 mesure : il en faut au moins 2 avant de corriger.'
    : Math.abs(info.bias) < 0.5 ? `Tes estimations sont justes (${info.n} mesures) : aucune correction.`
    : `Tu ${info.bias > 0 ? 'sous-estimes' : 'surestimes'} tes reps en réserve d'environ ${fmt(Math.abs(info.bias))} rep (${info.n} mesures) : l'app corrige automatiquement tes RIR.`;
  return `<div class="lbl" style="margin-top:12px">Dernière série à l'échec</div>
    <div class="chips">${[['off', 'Jamais'], ['isolation', 'Isolation seulement'], ['all', 'Tous les exercices']].map(([k, v]) => `<button class="chip ${st.failureMode === k ? 'on' : ''}" data-a="set-opt" data-k="failureMode" data-v="${k}">${v}</button>`).join('')}</div>
    <p class="muted small">${{ off: 'Toutes les séries s\'arrêtent à ton RIR cible.', isolation: 'Bon compromis : l\'échec apporte un léger plus pour le muscle, et sur l\'isolation il coûte peu en fatigue et en risque.', all: 'Possible, mais sur les gros mouvements lourds (squat, soulevé de terre), l\'échec fatigue beaucoup pour aucun gain de force supplémentaire.' }[st.failureMode || 'off']}
      La série à l'échec est comptée comme volontaire : elle ne fait pas baisser tes charges. 📚 ${esc(refShort('robinson2024'))} · ${esc(refShort('refalo2023'))}</p>
    <div class="lbl" style="margin-top:12px">Calibration du RIR</div>
    <p class="small" style="margin:0">${esc(biasTxt)}</p>
    <p class="muted small">Tout le monde se trompe un peu sur son RIR, surtout loin de l'échec. En estimant ton RIR puis en continuant jusqu'à l'échec, l'app mesure ton écart et corrige ses calculs. 📚 ${esc(refShort('halperin2022'))}</p>
    <label class="row check-row" style="margin-top:4px"><input type="checkbox" data-s="autoCalib" ${st.autoCalib ? 'checked' : ''}> Calibration automatique toutes les ~2 semaines (sur un exercice d'isolation)</label>
    ${info.n ? '<button class="link small" data-a="calib-reset">Réinitialiser la calibration</button>' : ''}`;
}

function setField(key, label, val) {
  return `<label class="field"><span>${label}</span><input inputmode="decimal" data-s="${key}" value="${esc(String(val).replace('.', ','))}"></label>`;
}

/* ----- Compte ----- */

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

/* ---------------- Rendu ---------------- */

function render() {
  refreshRirBias();
  const views = { today: viewToday, program: viewProgram, history: viewHistory, stats: viewStats, more: viewMore, summary: viewSummary, science: viewScience, programs: viewPrograms, generate: viewGenerate };
  $('#app').innerHTML = (views[ui.view] || viewToday)();
  const navView = { summary: 'today', science: 'more', programs: 'program', generate: 'program' }[ui.view] || ui.view;
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === navView));
  tick();
}

