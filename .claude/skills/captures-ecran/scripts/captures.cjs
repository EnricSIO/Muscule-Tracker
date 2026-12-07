/* Captures de Muscu Log avec des données réalistes (10 semaines d'historique, 3 séances / semaine).
   Usage : node captures.cjs <dossier> [mobile|ordi|tout] [échelle]
   - Lance son propre `vite preview` (compiler avant : npx vite build).
   - mobile : iPhone 13 + iPad Mini portrait, pages entières (pour comparer au pixel).
   - ordi : 1440×900 (et 1024×768), écran visible.
   - échelle : 1 (défaut, pour soi) ou 2 (captures montrées à l'utilisateur / README). */
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const [out = '.', mode = 'tout', scale = '1'] = process.argv.slice(2);
const root = process.cwd();
const PORT = 4900 + Math.floor(Math.random() * 500);
const BASE = `http://localhost:${PORT}/`;
fs.mkdirSync(out, { recursive: true });

/** Données : dates fixes (comparaisons au pixel stables d'un jour à l'autre) relatives à « maintenant ». */
function seed() {
  const { store } = window.muscu; const st = store.state; const days = st.program.days;
  const W = 7 * 864e5; const now = Date.now(); const sess = [];
  for (let w = 9; w >= 0; w--) for (let k = 0; k < 3; k++) {
    const t = now - w * W - (6 - k * 2) * 864e5 - 3 * 3600e3; if (t > now - 864e5) continue;
    const d = days[sess.length % days.length];
    sess.push({ id: 's' + sess.length, dayId: d.id, dayName: d.name, date: t, end: t + 52 * 60e3, notes: '', prs: (w % 3 === 0 && k === 0) ? ['x'] : [],
      entries: d.exercises.map((ex, i) => ({ exId: ex.id, name: ex.name, sets: [0, 1, 2].map(() => ({ weight: [60, 50, 45, 12, 14][i % 5] + (9 - w) * 2.5, reps: 8, rir: 2 })) })) });
  }
  st.sessions = sess; store.commit();
}

async function page(browser, opts) {
  const c = await browser.newContext({ ...opts, serviceWorkers: 'block' });
  await c.addInitScript(() => { try { localStorage.setItem('muscu.tour.v1', '1'); localStorage.setItem('muscu.nudge', '1'); } catch { /* */ } });
  const p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
  await p.goto(BASE); await p.waitForTimeout(600);
  await p.evaluate(seed); await p.waitForTimeout(200);
  return p;
}

/** Écrans : [nom, action]. L'action part de n'importe quel écran. */
const SCREENS = [
  ['seance', (p) => p.click('#nav [data-v=today]')],
  ['programme', (p) => p.click('#nav [data-v=program]')],
  ['programme-exercice', async (p) => { await p.click('#nav [data-v=program]'); await p.locator('[data-a=ex-open]').nth(1).click(); }],
  ['progres-bilan', async (p) => { await p.click('#nav [data-v=progress]'); await p.click('[data-t=overview]'); }],
  ['progres-seances', async (p) => { await p.click('#nav [data-v=progress]'); await p.click('[data-t=sessions]'); }],
  ['progres-exercices', async (p) => { await p.click('#nav [data-v=progress]'); await p.click('[data-t=exercises]'); }],
  ['profil', (p) => p.click('#nav [data-v=more]')],
  ['generateur', async (p) => { await p.click('#nav [data-v=program]'); await p.click('[data-a=go-generate]'); }],
  ['seance-en-cours', async (p) => { await p.click('#nav [data-v=today]'); await p.click('[data-a=start]'); }],
];

(async () => {
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  const browser = await chromium.launch();
  const targets = [];
  if (mode !== 'ordi') targets.push(['iphone', { ...devices['iPhone 13'] }, true], ['ipad', { ...devices['iPad Mini'] }, true]);
  if (mode !== 'mobile') targets.push(['ordi-1440', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: +scale }, false],
    ['ordi-1024', { viewport: { width: 1024, height: 768 }, deviceScaleFactor: +scale }, false]);
  let errors = 0;
  try {
    for (const [name, opts, full] of targets) {
      const p = await page(browser, opts);
      for (const [screen, go] of SCREENS) {
        await go(p); await p.waitForTimeout(350);
        const file = path.join(out, `${name}-${screen}.png`);
        await p.screenshot({ path: file, fullPage: full });
      }
      if (p.errors.length) { errors++; console.log(`ERREURS ${name} :`, p.errors); }
      await p.context().close();
    }
  } finally { await browser.close(); server.kill(); }
  console.log(`${targets.length * SCREENS.length} captures dans ${out}${errors ? ' — avec erreurs JS' : ''}`);
  process.exit(errors ? 1 : 0);
})();
