'use strict';
/*
 * Tests de bout en bout dans un vrai navigateur (Chromium via Playwright), sur la version compilée.
 *   npm run e2e        (compile puis lance les tests)
 * Nécessite Playwright + Chromium installés sur la machine.
 */
const { spawn } = require('child_process');
const path = require('path');
const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');

const root = path.join(__dirname, '..', '..');
const PORT = 4300 + Math.floor(Math.random() * 500);
const BASE = `http://localhost:${PORT}/`;
const DAY = 864e5;
let failures = 0;

/* ---------- Fausse base Supabase (en mémoire) pour tester la synchro ---------- */
function fakeSupabase() {
  const DB = { users: {}, sessions: [], profiles: [], watch_tokens: [] };
  let n = 0;
  const filt = (rows, u) => {
    let r = rows;
    for (const [k, v] of u.searchParams) {
      if (['select', 'order', 'on_conflict', 'columns', 'limit', 'offset'].includes(k)) continue;
      if (v.startsWith('eq.')) r = r.filter((x) => String(x[k]) === v.slice(3));
      else if (v.startsWith('in.(')) { const ids = v.slice(4, -1).split(',').map((s) => s.replace(/^"|"$/g, '')); r = r.filter((x) => ids.includes(String(x[k]))); }
    }
    return r;
  };
  const handler = async (route) => {
    const req = route.request(); const u = new URL(req.url()); const m = req.method();
    const auth = req.headers().authorization || ''; const uid = auth.startsWith('Bearer tok-') ? auth.slice(11) : null;
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: body === undefined ? '' : JSON.stringify(body) });
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    const sess = (user) => ({ access_token: `tok-${user.id}`, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: `r-${user.id}`, user });
    if (u.pathname === '/auth/v1/signup') { const b = JSON.parse(req.postData()); const user = { id: `u${++n}`, email: b.email, aud: 'authenticated', role: 'authenticated' }; DB.users[b.email] = { user, pw: b.password }; return json(200, sess(user)); }
    if (u.pathname === '/auth/v1/token') { const b = JSON.parse(req.postData()); const e = DB.users[b.email]; if (!e || e.pw !== b.password) return json(400, { error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials', error_code: 'invalid_credentials' }); return json(200, sess(e.user)); }
    if (u.pathname === '/auth/v1/user') { const e = Object.values(DB.users).find((x) => x.user.id === uid); return e ? json(200, e.user) : json(401, { msg: 'no' }); }
    if (u.pathname === '/auth/v1/logout') return json(204);
    if (!uid) return json(401, { message: 'JWT required' });
    const table = u.pathname.split('/').pop(); const T = DB[table];
    if (m === 'GET') {
      const rows = filt(T.filter((x) => x.user_id === uid), u).sort((a, b) => (a.started_at || '').localeCompare(b.started_at || ''));
      if ((req.headers().accept || '').includes('vnd.pgrst.object')) return rows.length === 1 ? json(200, rows[0]) : json(406, { code: 'PGRST116', message: 'no rows' });
      return json(200, rows);
    }
    if (m === 'POST') {
      let body = JSON.parse(req.postData()); if (!Array.isArray(body)) body = [body];
      for (const row of body) {
        if (row.user_id !== uid) return json(403, { message: 'RLS' });
        const key = table === 'sessions' ? (x) => x.user_id === row.user_id && x.id === row.id : (x) => x.user_id === row.user_id;
        const i = T.findIndex(key); if (i >= 0) T[i] = { ...T[i], ...row }; else T.push(row);
      }
      return json(201);
    }
    if (m === 'DELETE') { const del = filt(T.filter((x) => x.user_id === uid), u); DB[table] = T.filter((x) => !del.includes(x)); return json(204); }
    return json(400, { message: 'unhandled' });
  };
  return { DB, handler };
}

/* ---------- Outils ---------- */
async function newPage(browser, { supabase = null, tour = false } = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  // La présentation de première visite est marquée comme vue, sauf pour le test qui la vérifie
  await ctx.addInitScript(({ sb, tour }) => { window.__MUSCU_SUPABASE__ = sb; if (!tour) try { localStorage.setItem('muscu.tour.v1', '1'); } catch { /* ignore */ } },
    { sb: supabase ? { url: 'https://fake.supabase.co', key: 'anon' } : null, tour });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  p.on('console', (m) => { if (process.env.DEBUG && m.type() !== 'log') console.log('   [console]', m.text().slice(0, 300)); });
  p.on('dialog', (d) => d.accept());
  await p.goto(BASE);
  return { ctx, p };
}
const S = (p, fn, arg) => p.evaluate(fn, arg); // raccourci evaluate
/** Valide toutes les séries restantes de la séance en cours (via la logique de l'app). */
const doAll = (p) => S(p, () => { const { logic, state } = window.muscu; state.active.entries.forEach((e, i) => e.sets.forEach((x, k) => { if (!x.done) logic.toggleSet(i, k); })); });
async function test(name, fn) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  try { await fn(); console.log(`✔ ${name}`); } catch (e) { failures++; const at = (e.stack || '').split('\n').find((l) => l.includes('run.cjs')) || ''; console.log(`✘ ${name}\n   ${e.message.split('\n').slice(0, 6).join('\n   ')}\n   ${at.trim()}`); }
}

(async () => {
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' });
  for (let i = 0; i < 40; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  const browser = await chromium.launch();
  try {
    /* ----- 0. Présentation à la première visite ----- */
    await test('présentation : affichée une fois, puis accessible depuis Profil et l\'accueil', async () => {
      const { ctx, p } = await newPage(browser, { tour: true });
      await p.waitForSelector('.tour');
      for (let i = 0; i < 2; i++) await p.click('[data-a=tour-next]');
      assert.equal(await p.textContent('[data-a=tour-next]'), 'C\'est parti');
      await p.click('[data-a=tour-next]');
      assert.equal(await p.locator('.tour').count(), 0);
      await p.reload(); await p.waitForTimeout(300);
      assert.equal(await p.locator('.tour').count(), 0, 'ne revient pas après fermeture');
      await p.click('#nav [data-v=more]'); await p.click('.menu [data-a=tour-open]');
      await p.waitForSelector('.tour'); await p.click('[data-a=tour-close]');
      await p.click('[data-a=section][data-id=glossary]');
      assert.ok((await p.textContent('.glossary')).includes('RIR'));
      await p.click('[data-a=section][data-id=train]');
      assert.ok(await p.isVisible('[data-s=daysPerWeek]'), 'réglages visibles une fois le bloc ouvert');
      await p.click('#nav [data-v=today]'); await p.click('.topline [data-a=tour-open]');
      await p.waitForSelector('.tour');
      assert.deepEqual(p.errors, []);
      await ctx.close();
    });

    /* ----- 1. Compatibilité avec les données de l'ancienne version ----- */
    await test('données de l\'ancienne version reprises', async () => {
      const { p } = await newPage(browser);
      await S(p, () => {
        const t = Date.now() - 3 * 864e5;
        localStorage.setItem('muscu.v1', JSON.stringify({ program: { days: [{ id: 'd1', name: 'Ancienne A', exercises: [
          { id: 'e1', name: 'Squat', sets: 3, repMin: 5, repMax: 8, increment: 2.5, startWeight: 40, rest: 180 },
          { id: 'e2', name: 'Tractions lestées', sets: 3, repMin: 5, repMax: 8, increment: 2.5, startWeight: 0, rest: 75 },
          // Ancienne liste de muscles (« Dos », « Épaules »), réglée à la main
          { id: 'e3', name: 'Rowing barre', sets: 3, repMin: 8, repMax: 12, increment: 2.5, startWeight: 40, rest: 120, muscles: ['back', 'shoulders'], autoMuscles: false }] }] },
          sessions: [{ id: 's1', dayId: 'd1', dayName: 'Ancienne A', date: t, end: t + 3e6, notes: '', entries: [{ exId: 'e1', name: 'Squat', sets: [{ weight: 80, reps: 8, rir: 2 }] }] }],
          active: null, settings: { barWeight: 20 } }));
      });
      await p.reload();
      const r = await S(p, () => { const s = window.muscu.state; return { name: s.program.days[0].name, n: s.sessions.length, m: s.program.days[0].exercises[0].muscles, bw: s.program.days[0].exercises[1].bw, eng: s.settings.engine }; });
      assert.equal(r.name, 'Ancienne A'); assert.equal(r.n, 1); assert.deepEqual(r.m, ['quads', 'glutes']); assert.equal(r.bw, true); assert.equal(r.eng, 'science');
      assert.deepEqual(await S(p, () => window.muscu.state.program.days[0].exercises[2].muscles), ['upperback', 'reardelts', 'lats', 'biceps']);
      assert.match(await p.textContent('#app'), /Ancienne A/);
      assert.deepEqual(p.errors, []);
    });

    /* ----- 2. Séance : saisie, propagation, ajustement en direct, superset, fin ----- */
    await test('séance complète : saisie, suggestion, superset alterné, résumé', async () => {
      const { p } = await newPage(browser);
      await S(p, () => {
        const { store } = window.muscu; const ex = store.newExercise;
        store.state.program.days = [{ id: 'dA', name: 'Haut', exercises: [
          ex('Développé couché', 3, 6, 10, 2.5, 60, { rest: 180 }),
          ex('Tractions lestées', 3, 5, 8, 2.5, 10, { superset: true, rest: 75 }),
          ex('Pompes', 3, 10, 20, 0, 0, { rest: 75 })] }];
        store.commit();
      });
      await p.click('[data-a=start]');
      // Charge modifiée → propagée aux séries suivantes ; le champ garde le focus pendant la saisie
      const w0 = p.locator('[data-set="0:0"][data-f=weight]');
      await w0.click(); await w0.fill(''); await w0.type('62,5');
      assert.equal(await w0.inputValue(), '62,5');
      assert.equal(await p.evaluate(() => document.activeElement?.getAttribute('data-set')), '0:0');
      assert.equal(await S(p, () => window.muscu.state.active.entries[0].sets[1].weight), 62.5);
      // RIR 5 sur la série 1 → suggestion de charge plus lourde
      await p.click('[data-set="0:0"][data-f=rir] [data-rir="5"]');
      await p.click('[data-a=toggle][data-ei="0"][data-si="0"]');
      assert.match(await p.textContent('#app'), /Série facile/);
      await p.click('[data-a=apply-sug]');
      const ws = await S(p, () => window.muscu.state.active.entries[0].sets.map((s) => s.weight));
      assert.ok(ws[1] > 62.5 && ws[2] === ws[1]);
      // Superset alterné : 1:15 puis « Ensuite : Pompes », puis retour aux tractions
      await p.click('.mini[data-ei="1"]'); // passe aux tractions
      await p.click('[data-a=toggle][data-ei="1"][data-si="0"]');
      assert.match(await p.textContent('#timer'), /Ensuite : B2 · Pompes · série 1/);
      await p.click('[data-a=toggle][data-ei="2"][data-si="0"]'); // l'écran est passé tout seul aux pompes
      assert.match(await p.textContent('#timer'), /Ensuite : B1 · Tractions lestées · série 2/);
      // Tout valider puis terminer
      await doAll(p);
      await p.click('[data-a=finish] >> nth=0');
      assert.match(await p.textContent('#app'), /la prochaine fois/);
      assert.equal(await S(p, () => window.muscu.state.sessions.length), 1);
      assert.deepEqual(p.errors, []);
    });

    /* ----- 3. Dernière série à l'échec + calibration du RIR ----- */
    await test('échec volontaire et calibration du RIR', async () => {
      const { p } = await newPage(browser);
      await S(p, () => { const { store, logic } = window.muscu; store.state.settings.failureMode = 'isolation'; store.commit(); logic.startSession(store.state.program.days[0].id); });
      const curl = await S(p, () => window.muscu.state.active.entries.findIndex((e) => e.name === 'Curl biceps'));
      assert.ok(await S(p, (i) => window.muscu.state.active.entries[i].sets[2].fail, curl));
      // Va jusqu'à la dernière série du curl, puis saisie à l'écran : RIR estimé 1 à 10 reps, 14 au total
      await S(p, (c) => { const { logic, state } = window.muscu; state.active.entries.forEach((e, i) => e.sets.forEach((x, k) => { if (!x.done && !(i === c && k === 2)) logic.toggleSet(i, k); })); }, curl);
      await p.click(`[data-set="${curl}:2"][data-f=est] [data-rir="1"]`);
      await p.fill(`[data-set="${curl}:2"][data-f=reps]`, '14');
      await p.click(`[data-a=toggle][data-ei="${curl}"][data-si="2"]`);
      await p.click('[data-a=finish] >> nth=0');
      const set = await S(p, () => window.muscu.state.sessions[0].entries.find((e) => e.name === 'Curl biceps').sets[2]);
      assert.deepEqual([set.fail, set.est, set.at, set.reps, set.rir], [true, 1, 10, 14, 0]);
      await S(p, () => { const s = window.muscu.state; const c = JSON.parse(JSON.stringify(s.sessions[0])); c.id = 'x2'; c.date -= 864e5; s.sessions.unshift(c); window.muscu.store.commit(); });
      const b = await S(p, () => window.muscu.logic.rirBiasInfo());
      assert.equal(b.n, 2); assert.ok(b.bias > 0);
      // Sans échec : calibration automatique proposée
      await S(p, () => { const { store, logic } = window.muscu; store.state.settings.failureMode = 'off'; store.state.settings.rirBiasResetAt = Date.now(); logic.startSession(store.state.program.days[0].id); });
      assert.equal(await S(p, () => window.muscu.state.active.entries.filter((e) => e.calib).length), 1);
      assert.deepEqual(p.errors, []);
    });

    /* ----- 4. Remplacement en séance, douleur, annulation ----- */
    await test('remplacement en séance, douleur ×2 → programme modifié, annulable', async () => {
      const { p } = await newPage(browser);
      const startA = () => S(p, () => { const { store, logic } = window.muscu; logic.cancelSession(true); logic.startSession(store.state.program.days[0].id); });
      await startA();
      await p.click('.mini[data-ei="1"]');
      await p.click('[data-a=sess-swap-open][data-ei="1"]');
      await p.click('[data-a=sess-swap] >> nth=0');
      const e = await S(p, () => window.muscu.state.active.entries[1]);
      assert.equal(e.swappedFrom, 'Développé couché'); assert.notEqual(e.name, 'Développé couché');
      for (let k = 0; k < 2; k++) {
        await startA();
        await p.click('.mini[data-ei="2"]');
        await p.click('[data-a=sess-swap-open][data-ei="2"]');
        await p.click('[data-a=sess-swap-reason][data-v=pain]');
        await p.click('[data-a=sess-swap] >> nth=0');
      }
      await S(p, () => window.muscu.logic.cancelSession(true));
      assert.notEqual(await S(p, () => window.muscu.state.program.days[0].exercises[2].name), 'Rowing barre');
      assert.ok(await p.isVisible('.coach'));
      await p.click('.coach .coach-h'); // déplie le message du coach
      await p.click('[data-a=coach-undo]');
      assert.equal(await S(p, () => window.muscu.state.program.days[0].exercises[2].name), 'Rowing barre');
      assert.deepEqual(p.errors, []);
    });

    /* ----- 4 bis. Cycles d'entraînement ----- */
    await test('cycles : blocs (phase, recalcul, décharge planifiée), ondulatoire, puis aucun', async () => {
      const { ctx, p } = await newPage(browser);
      const W = 7 * 864e5;
      // Historique : 3 séances sur le premier exercice (polyarticulaire) du programme
      await S(p, () => {
        const { store } = window.muscu; const st = store.state; const d = st.program.days[0];
        st.sessions = [3, 2, 1].map((k) => ({ id: 'h' + k, dayId: d.id, dayName: d.name, date: Date.now() - k * 3 * 864e5, end: Date.now() - k * 3 * 864e5 + 3e6, notes: '',
          entries: d.exercises.map((e) => ({ exId: e.id, name: e.name, sets: [0, 1, 2].map(() => ({ weight: e.bw ? 0 : 60, reps: 8, rir: 2 })) })) }));
        store.commit();
      });
      // Choix « Par blocs » dans Programme
      await p.click('#nav [data-v=program]');
      await p.click('[data-a=section][data-id=cycle]');
      await p.click('[data-a=cycle-mode][data-v=block]');
      let st = await S(p, () => window.muscu.state.settings.cycle);
      assert.equal(st.mode, 'block');
      await p.click('#nav [data-v=today]');
      assert.ok((await p.textContent('.cycle-strip')).includes('Semaine 1/8'));
      // Semaine 5 = début de la phase Force : fourchette 4–6, charge recalculée depuis le 1RM
      await S(p, (W) => { const { store } = window.muscu; store.state.settings.cycle.start -= 4 * W; store.commit(); }, W);
      const r = await S(p, () => {
        const { logic, state } = window.muscu; const ex = state.program.days[0].exercises.find((e) => e.type !== 'isolation' && !e.bw && e.increment > 0);
        const plan = logic.planFor(ex); const t = logic.computeTarget(ex, plan);
        return { id: ex.id, key: plan.key, min: plan.repMin, max: plan.repMax, kind: t.kind, reps: t.reps[0], w: t.weight };
      });
      assert.deepEqual([r.key, r.min, r.max, r.kind, r.reps], ['force', 4, 6, 'phase', 4]);
      assert.ok(r.w > 60, `charge plus lourde à 4 reps qu'à 8 (${r.w} kg)`);
      // Séance : l'entrée est étiquetée « force » ; la séance suivante progresse dans la phase (plus de recalcul)
      await S(p, () => { const { logic, state } = window.muscu; logic.startSession(state.program.days[0].id); });
      await p.waitForSelector('.focus');
      assert.ok((await p.textContent('.focus .focus-meta')).includes('Force 4–6'));
      await doAll(p);
      await p.click('[data-a=finish] >> nth=0');
      const after = await S(p, (id) => {
        const { logic, state } = window.muscu; const s = state.sessions[state.sessions.length - 1];
        const e = s.entries.find((x) => x.exId === id); const ex = state.program.days.flatMap((d) => d.exercises).find((x) => x.id === id);
        return { ph: e.ph, q: e.q, kind: logic.computeTarget(ex).kind };
      }, r.id);
      assert.equal(after.ph, 'force'); assert.equal(after.q, 2); assert.notEqual(after.kind, 'phase');
      // Semaine 8 : décharge planifiée par le cycle
      await S(p, (W) => { const { store } = window.muscu; store.state.settings.cycle.start -= 3 * W; store.commit(); }, W);
      await p.click('#nav [data-v=today]');
      assert.ok((await p.textContent('.cycle-strip')).includes('Décharge'));
      await p.click('[data-a=start]');
      assert.equal(await S(p, () => window.muscu.state.active.deload), true);
      await doAll(p); await p.click('[data-a=finish] >> nth=0');
      assert.equal(await S(p, () => window.muscu.state.sessions.at(-1).deload), true);
      // Ondulatoire : l'intensité tourne d'une séance à l'autre
      await p.click('#nav [data-v=program]');
      await p.click('[data-a=cycle-mode][data-v=dup]');
      const k1 = await S(p, (id) => { const { logic, state } = window.muscu; return logic.planFor(state.program.days.flatMap((d) => d.exercises).find((x) => x.id === id)).key; }, r.id);
      assert.equal(k1, 'heavy');
      await S(p, () => { const { logic, state } = window.muscu; logic.startSession(state.program.days[0].id); });
      await doAll(p); await p.click('[data-a=finish] >> nth=0');
      const k2 = await S(p, (id) => { const { logic, state } = window.muscu; return logic.planFor(state.program.days.flatMap((d) => d.exercises).find((x) => x.id === id)).key; }, r.id);
      assert.equal(k2, 'medium');
      // Aucun : plus de cycle
      await p.click('#nav [data-v=program]');
      await p.click('[data-a=cycle-mode][data-v=none]');
      assert.equal(await S(p, () => window.muscu.state.settings.cycle), null);
      await p.click('#nav [data-v=today]');
      assert.equal(await p.locator('.cycle-strip').count(), 0);
      assert.deepEqual(p.errors, []);
      await ctx.close();
    });

    /* ----- 5. Plateau automatique et reprise après pause ----- */
    await test('plateau → nouvelle fourchette ; reprise après 5 semaines → charges allégées', async () => {
      const { p } = await newPage(browser);
      const r = await S(p, (DAY) => {
        const { store, logic } = window.muscu; const st = store.state;
        const d = st.program.days[0]; const ex = d.exercises[0];
        const vals = [100, 102, 99, 100, 98, 100, 99];
        st.sessions = vals.map((w, k) => { const t = Date.now() - (vals.length - k) * 5 * DAY; return { id: `p${k}`, dayId: d.id, dayName: d.name, date: t, end: t + 3e6, notes: '', prs: [], entries: [{ exId: ex.id, name: ex.name, sets: [0, 1, 2].map(() => ({ weight: w, reps: 6, rir: 2 })) }] }; });
        const n = logic.autoAdjustPlateaus();
        const t = logic.computeTarget(ex);
        const ex2 = d.exercises[1];
        st.sessions.push({ id: 'b1', dayId: d.id, dayName: 'A', date: Date.now() - 40 * DAY, end: Date.now() - 40 * DAY + 3e6, notes: '', entries: [{ exId: ex2.id, name: ex2.name, sets: [0, 1, 2].map(() => ({ weight: 80, reps: 8, rir: 2 })) }] });
        st.sessions.sort((a, b) => a.date - b.date);
        st.sessions = st.sessions.filter((s) => s.id === 'b1');
        const back = logic.computeTarget(ex2);
        return { n, kind: t.kind, range: [ex.repMin, ex.repMax], back: back.kind, bw: back.weight };
      }, DAY);
      assert.equal(r.n, 1); assert.equal(r.kind, 'reset'); assert.deepEqual(r.range, [9, 13]);
      assert.equal(r.back, 'down'); assert.ok(r.bw < 80);
      assert.deepEqual(p.errors, []);
    });

    /* ----- 6. Générateur : génération, remplacement, retrait, activation ----- */
    await test('générateur : changer / saisir / retirer un exercice puis activer', async () => {
      const { p } = await newPage(browser);
      await S(p, () => {
        const { store } = window.muscu; const d = store.state.program.days[0]; const t = Date.now() - 2 * 864e5;
        store.state.sessions = [{ id: 'h1', dayId: d.id, dayName: d.name, date: t, end: t + 3e6, notes: '', prs: [], entries: [{ exId: d.exercises[1].id, name: 'Développé couché', sets: [0, 1, 2].map(() => ({ weight: 80, reps: 8, rir: 2 })) }] }];
        store.commit();
      });
      await p.click('#nav [data-v=program]'); await p.click('[data-v=programs]'); await p.click('[data-v=generate]');
      await p.click('[data-a=gen-run]');
      const names = () => S(p, () => window.muscu.store.ui.gen.result.program.days.map((d) => d.exercises.map((e) => e.name)));
      const before = await names();
      assert.equal(before.length, 3);
      assert.deepEqual(new Set(before.map((d) => d.slice(0, 3).sort().join())).size, 1); // socle identique
      await p.click('[data-a=gen-swap-open][data-di="0"][data-xi="1"]');
      const k = await p.evaluate(() => [...document.querySelectorAll('.alt b')].findIndex((b) => b.textContent === 'Développé incliné haltères'));
      await p.click(`[data-a=gen-swap] >> nth=${k}`);
      const after = await names();
      assert.ok(after.every((d) => d.includes('Développé incliné haltères'))); // propagé aux 3 séances
      await p.click('[data-a=gen-swap-open][data-di="0"][data-xi="2"]');
      await p.fill('#swap-custom', 'Développé Larsen'); await p.click('[data-a=gen-swap-custom]');
      assert.ok((await names())[0].includes('Développé Larsen'));
      const n0 = (await names())[0].length;
      await p.click('[data-a=gen-swap-open][data-di="0"][data-xi="3"]'); await p.click('[data-a=gen-remove]');
      assert.equal((await names())[0].length, n0 - 1);
      await p.click('[data-a=gen-save][data-use="1"]');
      const st = await S(p, () => ({ lib: window.muscu.state.program.library.length, generated: !!window.muscu.state.program.meta?.generated }));
      assert.equal(st.lib, 1); assert.ok(st.generated);
      assert.match(await p.textContent('#app'), /Prochaine séance/);
      assert.deepEqual(p.errors, []);
    });

    /* ----- 7 bis. Éditeur : muscle principal + muscles secondaires en nombre libre ----- */
    await test('éditeur : muscles secondaires en nombre libre', async () => {
      const { p } = await newPage(browser);
      await p.click('#nav [data-v=program]');
      // Le soulevé de terre roumain du programme de départ : ischios, et les fessiers en secondaire
      const di = 1; const xi = 0;
      await p.locator('.days > .card').nth(di).locator('[data-a=ex-open]').nth(xi).click();
      // Les muscles sont dans « Plus de réglages » (l'essentiel seul est affiché par défaut)
      await p.locator('.days > .card').nth(di).locator('[data-a=ex-adv]').click();
      const m = () => S(p, ([d, x]) => window.muscu.state.program.days[d].exercises[x].muscles, [di, xi]);
      assert.deepEqual(await m(), ['hams', 'glutes']);
      const card = p.locator('.days > .card').nth(di);
      await card.locator('[data-a=sec-muscle][data-v=upperback]').click();
      await card.locator('[data-a=sec-muscle][data-v=lats]').click();
      assert.deepEqual(await m(), ['hams', 'glutes', 'upperback', 'lats']);
      await card.locator('[data-a=sec-muscle][data-v=lats]').click();
      assert.deepEqual(await m(), ['hams', 'glutes', 'upperback']);
      // Le résumé montre tous les muscles
      assert.match(await card.locator('.ex-sum').nth(xi).textContent(), /Ischios \+ Fessiers, Haut du dos/);
      // Changer le principal : l'ancien secondaire du même nom en sort
      await card.locator(`[data-p="${di}:${xi}:muscle"]`).selectOption('glutes');
      assert.deepEqual(await m(), ['glutes', 'upperback']);
      assert.deepEqual(p.errors, []);
    });

    /* ----- 7. Éditeur : saisie sans perte de focus, repos, superset ----- */
    await test('éditeur de programme : saisie fluide, repos, superset', async () => {
      const { p } = await newPage(browser);
      await p.click('#nav [data-v=program]');
      await p.locator('[data-a=ex-open]').nth(0).click();
      const reps = p.locator('[data-p="0:0:repMax"]');
      await reps.click(); await reps.fill(''); await reps.type('12');
      assert.equal(await p.evaluate(() => document.activeElement?.getAttribute('data-p')), '0:0:repMax');
      assert.equal(await S(p, () => window.muscu.state.program.days[0].exercises[0].repMax), 12);
      await p.click('[data-a=ex-adv]');
      await p.click('[data-a=rest-set][data-v="180"]');
      assert.equal(await S(p, () => window.muscu.state.program.days[0].exercises[0].rest), 180);
      await p.check('[data-p="0:0:superset"]');
      assert.equal(await S(p, () => window.muscu.state.program.days[0].exercises[0].superset), true);
      assert.deepEqual(p.errors, []);
    });

    await test('éditeur : charge actuelle modifiable après une séance ; réglages gardés en quittant un champ', async () => {
      const { p } = await newPage(browser);
      // Une séance déjà faite sur le 1er exercice
      await S(p, () => {
        const { state, store } = window.muscu; const d = state.program.days[0]; const ex = d.exercises[0];
        state.sessions.push({ id: 's1', dayId: d.id, dayName: d.name, date: Date.now() - 2 * 864e5, end: Date.now() - 2 * 864e5 + 3600e3, notes: '',
          entries: [{ exId: ex.id, name: ex.name, sets: [{ weight: 50, reps: 8, rir: 2 }, { weight: 50, reps: 8, rir: 2 }, { weight: 50, reps: 8, rir: 2 }] }] });
        store.commit();
      });
      await p.click('#nav [data-v=program]');
      await p.locator('[data-a=ex-open]').nth(0).click();
      assert.equal(await p.locator('[data-p="0:0:startWeight"]').count(), 0);
      const cur = p.locator('[data-p="0:0:curWeight"]');
      const val = async () => Number((await cur.inputValue()).replace(',', '.'));
      const w0 = await val();
      assert.ok(w0 > 0);
      // Une série de plus : même charge par série (la séance d'avant en comptait 3)
      const sets = p.locator('[data-p="0:0:sets"]');
      await sets.fill('4'); await sets.blur();
      await p.waitForFunction(() => window.muscu.state.program.days[0].exercises[0].sets === 4);
      await p.waitForTimeout(100);
      assert.equal(await val(), w0);
      // Fourchette plus haute : charge recalculée (plus légère), affichée et modifiable
      const rmax = p.locator('[data-p="0:0:repMax"]'), rmin = p.locator('[data-p="0:0:repMin"]');
      await rmax.fill('15'); await rmax.blur();
      await rmin.fill('12'); await rmin.blur();
      await p.waitForFunction((w) => Number(document.querySelector('[data-p="0:0:curWeight"]').value.replace(',', '.')) < w, w0, { timeout: 3000 });
      await cur.fill('62,5'); await cur.blur();
      assert.deepEqual(await S(p, () => window.muscu.state.program.days[0].exercises[0].setWeight?.w), 62.5);
      assert.equal(await cur.inputValue(), '62,5');
      // La feuille du jour suit la charge réglée
      await S(p, () => { const { state, logic } = window.muscu; return logic.computeTarget(state.program.days[0].exercises[0]).weight; }).then((w) => assert.equal(w, 62.5));
      // Hausse de charge 2,5 kg sur un exercice d'isolation : gardée quand on quitte le champ
      const iso = await S(p, () => window.muscu.state.program.days[0].exercises.findIndex((e) => e.type === 'isolation'));
      assert.ok(iso >= 0);
      await p.locator('[data-a=ex-open]').nth(iso).click();
      await p.locator(`[data-ex="${await S(p, (i) => window.muscu.state.program.days[0].exercises[i].id, iso)}"] [data-a=ex-adv]`).click();
      const inc = p.locator(`[data-p="0:${iso}:increment"]`);
      await inc.click(); await inc.fill(''); await inc.type('2,5'); await inc.blur();
      assert.equal(await S(p, (i) => window.muscu.state.program.days[0].exercises[i].increment, iso), 2.5);
      assert.deepEqual(p.errors, []);
    });

    /* ----- 7 ter. Premier lancement : son propre programme, exercice par exercice, le nom suffit ----- */
    await test('premier lancement : créer son programme, le nom suffit', async () => {
      const { p } = await newPage(browser);
      await p.waitForSelector('[data-a=start-own]');
      await p.click('[data-a=start-own]');
      await p.click('[data-a=add-ex]');
      // Le nom est proposé pendant la saisie ; rien d'autre à remplir
      assert.ok(await p.locator('#ex-names option[value="Élévations latérales haltères"]').count());
      await p.fill('[data-p="0:0:name"]', 'Élévations latérales haltères');
      await p.locator('[data-p="0:0:name"]').blur();
      await p.click('[data-a=add-ex]');
      await p.fill('[data-p="0:1:name"]', 'Tractions');
      await p.locator('[data-p="0:1:name"]').blur();
      const exs = await S(p, () => window.muscu.state.program.days[0].exercises);
      assert.deepEqual(exs.map((e) => `${e.name} ${e.sets}x${e.repMin}-${e.repMax} +${e.increment}`),
        ['Élévations latérales haltères 3x10-15 +1', 'Tractions 3x6-10 +2.5']);
      assert.deepEqual(exs[0].muscles, ['sidedelts']);
      assert.equal(exs[1].bw, true);
      // Les réglages avancés restent repliés
      assert.equal(await p.locator('[data-a=rest-set]').count(), 0);
      // La charge se saisit directement (facultative) et sert de départ à la 1re séance
      // (un exercice qu'on vient d'ajouter reste ouvert)
      await p.fill('[data-p="0:0:startWeight"]', '8');
      await p.locator('[data-p="0:0:startWeight"]').blur();
      assert.equal(await S(p, () => window.muscu.state.program.days[0].exercises[0].startWeight), 8);
      // Depuis la feuille du jour : « Régler cet exercice » ouvre tous ses réglages
      await p.click('#nav [data-v=today]');
      await p.locator('.exrow').first().click();
      await p.click('[data-a=ex-settings]');
      await p.waitForSelector('[data-p="0:0:increment"]');
      assert.ok(await p.locator('[data-a=rest-set]').count() > 0);
      assert.deepEqual(p.errors, []);
    });

    /* ----- 7b. Programme : changer l'ordre (glisser-déposer, flèches, rotation) ----- */
    await test('programme : changer l\'ordre des exercices et des séances', async () => {
      const { p } = await newPage(browser);
      await p.click('#nav [data-v=program]');
      const names = () => S(p, () => window.muscu.state.program.days[0].exercises.map((e) => e.name));
      const days = () => S(p, () => window.muscu.state.program.days.map((d) => d.name));
      const before = await names();
      const d0 = await days();
      await p.locator('[data-a=reorder-open]').first().click();
      // Glisser le 1er exercice de deux lignes vers le bas
      const grip = p.locator('.ro-grip').nth(0);
      const box = await grip.boundingBox();
      const h = (await p.locator('.ro-row').nth(0).boundingBox()).height;
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await p.mouse.down();
      for (let k = 1; k <= 8; k++) await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + (2 * h * k) / 8);
      await p.mouse.up();
      const afterDrag = await names();
      assert.deepEqual(afterDrag, [before[1], before[2], before[0], ...before.slice(3)]);
      // Flèche : remonter le 3e
      await p.click(`[aria-label="Monter ${before[0]}"]`);
      assert.deepEqual((await names()).slice(0, 3), [before[1], before[0], before[2]]);
      // La séance descend dans la rotation
      if (d0.length > 1) { await p.click('[aria-label="Séance plus tard dans la rotation"]'); assert.deepEqual((await days()).slice(0, 2), [d0[1], d0[0]]); }
      await p.click('[data-a=reorder-done]');
      assert.equal(await p.locator('.ro-list').count(), 0);
      assert.deepEqual(p.errors, []);
    });

    /* ----- 7c. Programme : dupliquer une séance ----- */
    await test('programme : dupliquer une séance', async () => {
      const { p } = await newPage(browser);
      await p.click('#nav [data-v=program]');
      const days = () => S(p, () => window.muscu.state.program.days.map((d) => ({ id: d.id, name: d.name, ex: d.exercises.map((e) => e.name), ids: d.exercises.map((e) => e.id) })));
      const d0 = await days();
      await p.locator('[data-a=dup-day]').first().click();
      const d1 = await days();
      assert.equal(d1.length, d0.length + 1);
      const ci = d1.findIndex((d) => !d0.some((x) => x.id === d.id));
      const copy = d1[ci];
      assert.deepEqual(copy.ex, d0[0].ex);
      assert.notEqual(copy.id, d0[0].id);
      assert.ok(copy.ids.every((id) => !d0[0].ids.includes(id)));
      assert.ok(!d0.some((d) => d.name === copy.name), `nom libre : ${copy.name}`);
      // Modifier la copie ne touche pas l'originale
      await p.evaluate((ci) => { window.muscu.logic.setExerciseField(ci, 0, 'sets', '5'); }, ci);
      assert.notEqual(await S(p, () => window.muscu.state.program.days[0].exercises[0].sets), 5);
      assert.deepEqual(p.errors, []);
    });

    /* ----- 8. Tous les écrans s'affichent sans erreur ni débordement ----- */
    await test('tous les écrans, sans erreur ni défilement horizontal', async () => {
      const { p } = await newPage(browser);
      for (const v of ['today', 'program', 'programs', 'generate', 'history', 'stats', 'more', 'science']) {
        await S(p, (view) => window.muscu.store.go(view), v);
        assert.ok((await p.textContent('#app')).length > 50, v);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `débordement sur ${v}`);
      }
      assert.deepEqual(p.errors, []);
    });

    /* ----- 8 ter. Ordinateur : navigation à gauche, séances en colonnes, listes + détail ----- */
    await test('ordinateur : mise en page large, sans débordement', async () => {
      for (const width of [1024, 1440]) {
        const ctx = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
        await ctx.addInitScript(() => { window.__MUSCU_SUPABASE__ = null; try { localStorage.setItem('muscu.tour.v1', '1'); } catch { /* ignore */ } });
        const p = await ctx.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
        await p.goto(BASE);
        // Navigation en colonne à gauche
        const nav = await p.locator('#nav').boundingBox();
        assert.ok(nav.x === 0 && nav.height >= 800 && nav.width < 300, `navigation latérale (${width})`);
        // Séance du jour : la semaine à côté, « Commencer » dans la page
        assert.ok(await p.locator('.today-side .sh').first().isVisible());
        // Programme : séances côte à côte
        await p.click('#nav [data-v=program]');
        const cols = await p.$$eval('.days > .card', (els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
        assert.ok(cols.length >= 2 && cols[0] === cols[1], 'séances en colonnes');
        // Progrès : liste des séances à gauche, détail à droite
        await S(p, () => { const { store } = window.muscu; const d = store.state.program.days[0]; const t = Date.now() - 864e5;
          store.state.sessions = [{ id: 'h1', dayId: d.id, dayName: d.name, date: t, end: t + 3e6, notes: '', prs: [], entries: [{ exId: d.exercises[0].id, name: d.exercises[0].name, sets: [{ weight: 60, reps: 8, rir: 2 }] }] }];
          store.commit(); });
        await p.click('#nav [data-v=progress]');
        // Assiduité : des cases de calendrier, pas des tuiles géantes
        const cell = await p.locator('.heat-cell').first().boundingBox();
        assert.ok(cell.width > 10 && cell.width < 60 && Math.abs(cell.width - cell.height) < 2, `cases d'assiduité : ${Math.round(cell.width)} px (${width})`);
        await p.click('[data-t=sessions]');
        assert.ok(await p.locator('.md-detail h2').isVisible(), 'détail de la séance');
        for (const v of ['today', 'program', 'programs', 'generate', 'history', 'stats', 'more', 'science']) {
          await S(p, (view) => window.muscu.store.go(view), v);
          assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `débordement sur ${v} (${width})`);
        }
        assert.deepEqual(errors, []);
        await ctx.close();
      }
    });

    /* ----- 8 bis. Hors-ligne : l'app se recharge sans réseau (service worker) ----- */
    await test('hors-ligne : l\'app se recharge sans réseau', async () => {
      const ctx = await browser.newContext({ ...devices['iPhone 13'] });
      await ctx.addInitScript(() => { window.__MUSCU_SUPABASE__ = null; try { localStorage.setItem('muscu.tour.v1', '1'); } catch { /* ignore */ } });
      const p = await ctx.newPage();
      await p.goto(BASE);
      await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(async () => { await p.reload(); });
      await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
      await ctx.setOffline(true);
      await p.reload();
      assert.match(await p.textContent('#app'), /Prochaine séance/);
      await ctx.close();
    });

    /* ----- 9. Synchronisation entre deux appareils (fausse base Supabase) ----- */
    await test('synchro : compte, 2 appareils, hors-ligne, suppression, déconnexion', async () => {
      const fake = fakeSupabase();
      const A = await newPage(browser, { supabase: true });
      await A.ctx.route('https://fake.supabase.co/**', fake.handler);
      await A.p.reload();
      // Séance faite avant de créer un compte
      await A.p.click('[data-a=start]');
      await doAll(A.p);
      await A.p.click('[data-a=finish] >> nth=0');
      await A.p.click('#nav [data-v=more]');
      await A.p.click('[data-a=auth-mode][data-m=signup]');
      await A.p.fill('input[name=email]', 'test@example.com'); await A.p.fill('input[name=password]', 'secret123');
      await A.p.click('form button.primary');
      // Fin de la première synchro complète (séances puis programme)
      await A.p.waitForFunction(() => window.muscu.sync.getUser() && window.muscu.sync.getLastSync() > 0 && window.muscu.sync.pendingCount() === 0);
      assert.equal(fake.DB.sessions.length, 1); assert.equal(fake.DB.profiles.length, 1);
      // Modification du programme sur A
      await S(A.p, () => { window.muscu.state.program.days[0].name = 'Haut du corps'; window.muscu.logic.programChanged(); });
      await A.p.waitForFunction(() => window.muscu.sync.pendingCount() === 0, null, { timeout: 8000 });
      assert.equal(fake.DB.profiles[0].program.days[0].name, 'Haut du corps');
      // Appareil B : mauvais mot de passe puis connexion
      const B = await newPage(browser, { supabase: true });
      await B.ctx.route('https://fake.supabase.co/**', fake.handler);
      await B.p.reload();
      await B.p.click('#nav [data-v=more]');
      await B.p.fill('input[name=email]', 'test@example.com'); await B.p.fill('input[name=password]', 'wrongpass');
      await B.p.click('form button.primary');
      await B.p.waitForSelector('#toast');
      assert.match(await B.p.textContent('#toast'), /incorrect/);
      await B.p.fill('input[name=email]', 'test@example.com'); await B.p.fill('input[name=password]', 'secret123');
      await B.p.click('form button.primary');
      await B.p.waitForFunction(() => window.muscu.state.sessions.length === 1 && window.muscu.state.program.days[0].name === 'Haut du corps');
      // Séance hors-ligne sur B, envoyée au retour du réseau
      await B.ctx.setOffline(true);
      await S(B.p, () => { const { store, logic } = window.muscu; logic.startSession(store.state.program.days[1].id); });
      await doAll(B.p);
      await B.p.click('[data-a=finish] >> nth=0');
      assert.equal(fake.DB.sessions.length, 1);
      await B.ctx.setOffline(false);
      await S(B.p, () => window.dispatchEvent(new Event('online')));
      await B.p.waitForFunction(() => window.muscu.sync.pendingCount() === 0);
      assert.equal(fake.DB.sessions.length, 2);
      // A récupère, B supprime, A perd la séance supprimée
      await S(A.p, () => window.muscu.sync.syncNow());
      assert.equal(await S(A.p, () => window.muscu.state.sessions.length), 2);
      await S(B.p, () => { const id = window.muscu.state.sessions[0].id; window.muscu.state.sessions = window.muscu.state.sessions.filter((s) => s.id !== id); window.muscu.sync.sessionDeleted(id); });
      await B.p.waitForFunction(() => window.muscu.sync.pendingCount() === 0);
      await S(A.p, () => window.muscu.sync.syncNow());
      assert.equal(fake.DB.sessions.length, 1);
      assert.equal(await S(A.p, () => window.muscu.state.sessions.length), 1);
      // Déconnexion : données retirées de l'appareil
      await A.p.click('#nav [data-v=more]'); await A.p.click('[data-a=logout]');
      await A.p.waitForFunction(() => !window.muscu.sync.getUser());
      assert.equal(await S(A.p, () => window.muscu.state.sessions.length), 0);
      assert.deepEqual(A.p.errors, []); assert.deepEqual(B.p.errors, []);
    });
    await test('montre : associer, séance de la montre prise en compte, dissocier', async () => {
      const fake = fakeSupabase();
      const A = await newPage(browser, { supabase: true });
      await A.ctx.route('https://fake.supabase.co/**', fake.handler);
      await A.p.reload();
      await A.p.click('#nav [data-v=more]');
      await A.p.click('[data-a=auth-mode][data-m=signup]');
      await A.p.fill('input[name=email]', 'montre@example.com'); await A.p.fill('input[name=password]', 'secret123');
      await A.p.click('form button.primary');
      await A.p.waitForFunction(() => window.muscu.sync.getUser() && window.muscu.sync.getLastSync() > 0 && window.muscu.sync.pendingCount() === 0);
      // Association : le code est affiché une fois, seul son hash part dans la base
      await A.p.click('[data-a=watch-pair]');
      const token = (await A.p.textContent('[data-watch-token]')).trim();
      assert.match(token, /^mt_[A-Za-z0-9_-]{43}$/);
      assert.equal(fake.DB.watch_tokens.length, 1);
      assert.equal(fake.DB.watch_tokens[0].token_hash, require('node:crypto').createHash('sha256').update(token).digest('hex'));
      assert.ok(!JSON.stringify(fake.DB).includes(token));
      await A.p.waitForSelector('[data-a=watch-unpair]');
      // Séance enregistrée par la montre pendant une décharge : décomptée une seule fois par l'app
      await S(A.p, () => { window.muscu.state.settings.deload = { left: 2 }; window.muscu.logic.programChanged(); });
      await A.p.waitForFunction(() => window.muscu.sync.pendingCount() === 0, null, { timeout: 8000 });
      const day = await S(A.p, () => window.muscu.state.program.days[0]);
      const t0 = Date.now() - 3600e3;
      fake.DB.sessions.push({ user_id: fake.DB.watch_tokens[0].user_id, id: `w-${t0}`, day_id: day.id, day_name: day.name,
        started_at: new Date(t0).toISOString(), ended_at: new Date(t0 + 3000e3).toISOString(), notes: '', prs: [], updated_at: new Date().toISOString(),
        entries: [{ exId: day.exercises[0].id, name: day.exercises[0].name, sets: [{ weight: 40, reps: 8 }] }], source: 'watch', deload: true, hr: { avg: 120 } });
      await S(A.p, () => window.muscu.sync.syncNow());
      await A.p.waitForFunction(() => window.muscu.sync.pendingCount() === 0, null, { timeout: 8000 });
      const st = await S(A.p, () => ({ dl: window.muscu.state.settings.deload, applied: window.muscu.state.settings.watchApplied, s: window.muscu.state.sessions.map((x) => x.source || 'app') }));
      assert.deepEqual(st.dl, { left: 1 });
      assert.deepEqual(st.applied, [`w-${t0}`]);
      assert.deepEqual(st.s, ['watch']);
      assert.deepEqual(fake.DB.profiles[0].settings.deload, { left: 1 });
      await S(A.p, () => window.muscu.sync.syncNow());
      assert.deepEqual(await S(A.p, () => window.muscu.state.settings.deload), { left: 1 });
      // Dissocier
      await A.p.click('[data-a=watch-unpair]');
      await A.p.waitForSelector('[data-a=watch-pair]:has-text("Associer")');
      assert.equal(fake.DB.watch_tokens.length, 0);
      assert.deepEqual(A.p.errors, []);
    });
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures ? `\n${failures} test(s) en échec` : '\nTous les tests de bout en bout passent ✅');
  process.exit(failures ? 1 : 0);
})();
