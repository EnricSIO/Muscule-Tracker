/* Outil de lecture : affiche les programmes générés pour quelques réglages.
   Copier dans evals/generator/, lancer avec CASES='[{...}]', puis supprimer. Ne pas committer. */
import { test } from 'vitest';
import type { GenParams } from '../../src/engine/types';
import { context } from './checks';

const BASE: GenParams = {
  goal: 'hypertrophy', days: 3, duration: 60, level: 'intermediate', equipment: 'gym',
  volume: 'optimal', variation: 'core', priorities: [], trend: true, seed: 0,
} as GenParams;

test.skipIf(!process.env.CASES)('programmes générés', () => {
  for (const c of JSON.parse(process.env.CASES || '[]') as Partial<GenParams>[]) {
    const ctx = context({ ...BASE, ...c } as GenParams);
    console.log(`## ${JSON.stringify(c)}`);
    ctx.program.days.forEach((d, i) => console.log(`${d.name} (${Math.round(ctx.minutes[i])} min): ${d.exercises
      .map((e) => `${e.name} ${e.sets}x${e.repMin}-${e.repMax} r${e.rest ?? '?'}${e.superset ? ' SS' : ''}`).join(' | ')}`));
    console.log(`vol ${JSON.stringify(Object.fromEntries(Object.entries(ctx.vol).map(([k, v]) => [k, Math.round(v * 10) / 10])))}`);
    for (const n of ctx.notes) if (n.level === 'warn') console.log(`note ${n.text}`);
  }
});
