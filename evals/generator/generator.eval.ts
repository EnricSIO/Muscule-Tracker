/* ============================================================
   Lance l'évaluation du générateur sur toute la grille de réglages,
   écrit le rapport (results/latest.md) et compare au score de référence
   (baseline.json) : un critère qui baisse fait échouer l'évaluation.

   npm run eval                      → rapport + comparaison
   UPDATE_BASELINE=1 npm run eval    → enregistre les scores actuels comme référence
   ============================================================ */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MUSCLES } from '../../src/engine/science';
import type { GenParams } from '../../src/engine/types';
import { CHECKS, context, grid } from './checks';

const DIR = dirname(fileURLToPath(import.meta.url));
const BASELINE = join(DIR, 'baseline.json');
/** Tolérance avant de considérer une baisse comme une régression (points de %). */
const TOLERANCE = 0.1;

const LABELS: Record<string, Record<string, string>> = {
  goal: { hypertrophy: 'muscle', strength: 'force', powerbuilding: 'les deux', general: 'forme' },
  equipment: { gym: 'salle', db: 'haltères', bw: 'poids du corps' },
  level: { beginner: 'débutant', intermediate: 'intermédiaire', advanced: 'avancé' },
  volume: { efficient: 'efficace', optimal: 'optimale', high: 'élevée' },
  variation: { core: 'socle', same: 'identique', varied: 'variée' },
};
const DIMS = ['goal', 'days', 'duration', 'level', 'equipment', 'volume', 'variation', 'priorities'] as const;
const dimValue = (p: GenParams, d: typeof DIMS[number]): string => {
  if (d === 'priorities') return p.priorities.length ? p.priorities.map((m) => MUSCLES[m]).join('+') : 'aucune';
  if (d === 'days') return `${p.days} j`;
  if (d === 'duration') return `${p.duration} min`;
  return LABELS[d]?.[p[d] as string] ?? String(p[d]);
};
const describe = (p: GenParams) => DIMS.map((d) => dimValue(p, d)).join(' · ');
const pct = (ok: number, n: number) => (n ? (100 * ok) / n : 100);
const f1 = (x: number) => x.toFixed(1).replace('.', ',');

test('évaluation du générateur', () => {
  const t0 = Date.now();
  const cases = grid();
  const stats = Object.fromEntries(CHECKS.map((c) => [c.id, { n: 0, ok: 0, slices: {} as Record<string, { n: number; ok: number }>, examples: [] as string[] }]));
  const worst: { p: GenParams; failed: string[]; details: string[] }[] = [];
  let allOk = 0;
  const byDays: Record<string, { n: number; ok: number }> = {};

  for (const p of cases) {
    const ctx = context(p);
    const failed: string[] = [];
    const details: string[] = [];
    for (const c of CHECKS) {
      if (c.applies && !c.applies(ctx)) continue;
      const s = stats[c.id];
      const problems = c.run(ctx);
      const ok = problems.length === 0;
      s.n++; if (ok) s.ok++;
      for (const d of DIMS) {
        const k = `${d}=${dimValue(p, d)}`;
        const sl = (s.slices[k] ||= { n: 0, ok: 0 });
        sl.n++; if (ok) sl.ok++;
      }
      if (!ok) {
        failed.push(c.id);
        details.push(`${c.id} : ${problems.slice(0, 3).join(' ; ')}`);
        if (s.examples.length < 5) s.examples.push(`${describe(p)} → ${problems.slice(0, 2).join(' ; ')}`);
      }
    }
    const cell = (byDays[`${p.days}|${p.duration}`] ||= { n: 0, ok: 0 });
    cell.n++; if (!failed.length) cell.ok++;
    if (!failed.length) allOk++;
    else worst.push({ p, failed, details });
  }

  const scores = Object.fromEntries(CHECKS.map((c) => [c.id, Math.round(pct(stats[c.id].ok, stats[c.id].n) * 10) / 10]));
  const global = Math.round(pct(allOk, cases.length) * 10) / 10;
  const base: { global: number; checks: Record<string, number> } | null = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : null;

  // ---------- Rapport ----------
  const L: string[] = [];
  L.push('# Évaluation du générateur', '');
  L.push(`${cases.length} programmes générés (toutes les combinaisons de réglages), ${CHECKS.length} critères, ${((Date.now() - t0) / 1000).toFixed(1)} s.`, '');
  L.push(`**Programmes sans aucun défaut : ${f1(global)} %**${base ? ` (référence : ${f1(base.global)} %)` : ''}`, '');
  L.push('| Critère | Réussite | Réf. | Cas concernés |', '|---|---:|---:|---:|');
  for (const c of CHECKS) {
    const s = stats[c.id]; const b = base?.checks[c.id];
    const delta = b === undefined ? '' : scores[c.id] > b + TOLERANCE ? ' ▲' : scores[c.id] < b - TOLERANCE ? ' ▼' : '';
    L.push(`| ${c.label} | ${f1(scores[c.id])} %${delta} | ${b === undefined ? '–' : `${f1(b)} %`} | ${s.n} |`);
  }
  L.push('', '## Programmes sans défaut, par séances et durée', '');
  const durs = [...new Set(cases.map((c) => c.duration))];
  L.push(`| | ${durs.map((d) => `${d} min`).join(' | ')} |`, `|---|${durs.map(() => '---:').join('|')}|`);
  for (const n of [...new Set(cases.map((c) => c.days))]) L.push(`| ${n} séances | ${durs.map((d) => `${f1(pct(byDays[`${n}|${d}`].ok, byDays[`${n}|${d}`].n))} %`).join(' | ')} |`);
  L.push('', '## Où ça coince', '');
  for (const c of CHECKS) {
    const s = stats[c.id];
    if (s.ok === s.n) continue;
    L.push(`### ${c.label} — ${f1(scores[c.id])} %`, '', `*Pourquoi ce critère :* ${c.why}`, '');
    const slices = Object.entries(s.slices).map(([k, v]) => ({ k, r: pct(v.ok, v.n), n: v.n })).filter((x) => x.r < 100).sort((a, b) => a.r - b.r).slice(0, 6);
    L.push(`Réglages les plus touchés : ${slices.map((x) => `${x.k.split('=')[1]} (${f1(x.r)} %)`).join(' · ')}`, '');
    L.push('Exemples :', ...s.examples.map((e) => `- ${e}`), '');
  }
  worst.sort((a, b) => b.failed.length - a.failed.length);
  L.push('## Les programmes les plus en échec', '');
  for (const w of worst.slice(0, 8)) {
    L.push(`**${describe(w.p)}** — ${w.failed.length} critères échoués`, ...w.details.map((d) => `- ${d}`), '');
  }
  mkdirSync(join(DIR, 'results'), { recursive: true });
  writeFileSync(join(DIR, 'results', 'latest.md'), L.join('\n'));

  if (process.env.UPDATE_BASELINE) {
    writeFileSync(BASELINE, JSON.stringify({ global, checks: scores }, null, 2) + '\n');
    return;
  }
  // ---------- Pas de régression ----------
  if (base) {
    const drops = CHECKS.filter((c) => base.checks[c.id] !== undefined && scores[c.id] < base.checks[c.id] - TOLERANCE)
      .map((c) => `${c.label} : ${f1(scores[c.id])} % < ${f1(base.checks[c.id])} %`);
    assert.deepEqual(drops, [], 'Régression du générateur (détails dans evals/generator/results/latest.md)');
  }
});
