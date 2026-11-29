'use strict';
// Test de bout en bout (navigateur) : npm run e2e
// Nécessite Playwright + Chromium. Lance un petit serveur local sur le dossier du projet.
const { spawn } = require('child_process');
const path = require('path');
const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');

const root = path.join(__dirname, '..', '..');
const PORT = 8790 + Math.floor(Math.random() * 100);
const DAY = 864e5;

(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.route('**/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.MUSCU_CONFIG={};' }));
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (d) => d.accept());
  const ok = (name) => console.log(`✔ ${name}`);
  try {
    await p.goto(`http://localhost:${PORT}/`);
    await p.evaluate(() => localStorage.clear());
    await p.reload();

    // 1. Dernière série à l'échec (isolation) + estimation du RIR
    await p.evaluate(() => { state.settings.failureMode = 'isolation'; save(); render(); });
    await p.click('[data-a=start]');
    const fails = await p.evaluate(() => state.active.entries.map((e) => `${e.name}:${e.sets.filter((s) => s.fail).length}`));
    assert.ok(fails.some((f) => f.startsWith('Curl biceps:1')), `échec sur l'isolation : ${fails}`);
    assert.ok(fails.some((f) => f.startsWith('Squat:0')), 'pas d\'échec sur le squat');
    const curl = await p.evaluate(() => state.active.entries.findIndex((e) => e.name === 'Curl biceps'));
    await p.selectOption(`[data-set="${curl}:2"][data-f=est]`, '1');
    await p.fill(`[data-set="${curl}:2"][data-f=reps]`, '14');
    for (const t of await p.locator('[data-a=toggle]').all()) await t.click();
    await p.click('[data-a=finish]');
    const saved = await p.evaluate(() => state.sessions[0].entries.find((e) => e.name === 'Curl biceps').sets[2]);
    assert.equal(saved.fail, true); assert.equal(saved.est, 1); assert.equal(saved.at, 10); assert.equal(saved.reps, 14);
    ok('série à l\'échec enregistrée avec l\'estimation (RIR réel 4, estimé 1)');

    // 2. Biais calculé après 2 mesures
    await p.evaluate(() => { const s = JSON.parse(JSON.stringify(state.sessions[0])); s.id = 'x2'; s.date -= DAY; state.sessions.unshift(s); save(); });
    const bias = await p.evaluate(() => rirBiasInfo());
    assert.equal(bias.n, 2); assert.ok(bias.bias > 0);
    ok(`biais de RIR mesuré : +${bias.bias} (sous-estimation)`);

    // 3. Calibration automatique quand l'échec est désactivé
    await p.evaluate(() => { state.settings.failureMode = 'off'; state.settings.rirBiasResetAt = Date.now(); save(); ui.view = 'today'; render(); });
    await p.click('[data-a=start]');
    const calib = await p.evaluate(() => state.active.entries.filter((e) => e.calib).map((e) => e.name));
    assert.equal(calib.length, 1);
    ok(`calibration automatique proposée sur : ${calib[0]}`);
    await p.evaluate(() => cancelSession(true));

    // 4. Remplacement en séance : machine occupée puis douleur ×2 → remplacement dans le programme
    const startA = () => p.evaluate(() => startSession(state.program.days[0].id));
    await startA();
    await p.click('[data-a=sess-swap-open][data-ei="1"]');
    await p.click('[data-a=sess-swap] >> nth=0');
    const swapped = await p.evaluate(() => state.active.entries[1]);
    assert.notEqual(swapped.name, 'Développé couché'); assert.equal(swapped.swappedFrom, 'Développé couché');
    ok(`machine occupée : Développé couché → ${swapped.name} (séance seulement)`);
    await p.evaluate(() => cancelSession(true));
    for (let k = 0; k < 2; k++) {
      await startA();
      await p.click('[data-a=sess-swap-open][data-ei="2"]');
      await p.click('[data-a=sess-swap-reason][data-v=pain]');
      await p.click('[data-a=sess-swap] >> nth=0');
      await p.evaluate(() => cancelSession(true));
    }
    const rowing = await p.evaluate(() => state.program.days[0].exercises[2].name);
    assert.notEqual(rowing, 'Rowing barre');
    const log = await p.evaluate(() => state.settings.coachLog.find((x) => x.kind === 'pain'));
    assert.ok(log);
    ok(`douleur ×2 : Rowing barre remplacé par ${rowing} dans le programme`);
    await p.evaluate(() => { ui.view = 'today'; render(); });
    assert.ok(await p.isVisible('.coach'));
    await p.click(`[data-a=coach-undo][data-id="${log.id}"]`);
    assert.equal(await p.evaluate(() => state.program.days[0].exercises[2].name), 'Rowing barre');
    ok('changement annulable depuis la carte du coach');

    // 5. Plateau → changement de fourchette automatique, charge recalculée
    const plateau = await p.evaluate((DAY) => {
      const d = state.program.days[0]; const ex = d.exercises[0]; // Squat 5–8
      state.sessions = []; state.settings.coachLog = [];
      const vals = [100, 100, 99, 100, 98, 100, 99];
      vals.forEach((w, k) => { const t = Date.now() - (vals.length - k) * 5 * DAY; state.sessions.push({ id: 'p' + k, dayId: d.id, dayName: d.name, date: t, end: t + 3e6, notes: '', prs: [], entries: [{ exId: ex.id, name: ex.name, sets: [{ weight: w, reps: 6, rir: 2 }, { weight: w, reps: 6, rir: 2 }, { weight: w, reps: 6, rir: 2 }] }] }); });
      state.sessions[1].entries[0].sets[0].weight = 102; // record ancien
      const n = autoAdjustPlateaus();
      const t = computeTarget(ex);
      return { n, range: [ex.repMin, ex.repMax], kind: t.kind, w: t.weight, log: state.settings.coachLog[0]?.text };
    }, DAY);
    assert.equal(plateau.n, 1); assert.equal(plateau.kind, 'reset');
    ok(`plateau : ${plateau.log} → ${plateau.w} kg (${plateau.kind})`);

    // 6. Reprise après 5 semaines : charges allégées
    const back = await p.evaluate((DAY) => {
      state.sessions.forEach((s) => { s.date -= 35 * DAY; s.end -= 35 * DAY; });
      const ex = state.program.days[0].exercises[1];
      state.sessions.push({ id: 'b1', dayId: state.program.days[0].id, dayName: 'A', date: Date.now() - 40 * DAY, end: Date.now() - 40 * DAY + 3e6, notes: '', entries: [{ exId: ex.id, name: ex.name, sets: [{ weight: 80, reps: 8, rir: 2 }, { weight: 80, reps: 8, rir: 2 }, { weight: 80, reps: 8, rir: 2 }] }] });
      state.sessions.sort((a, b) => a.date - b.date);
      return computeTarget(ex);
    }, DAY);
    assert.equal(back.kind, 'down'); assert.ok(back.weight < 80);
    ok(`reprise : ${back.msg}`);

    assert.deepEqual(errors, []);
    ok('aucune erreur JavaScript');
  } finally {
    await browser.close();
    server.kill();
  }
})().catch((e) => { console.error('✘', e.message); process.exit(1); });
