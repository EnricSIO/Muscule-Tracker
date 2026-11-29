import { test } from 'vitest';
import assert from 'node:assert/strict';

import * as G from '../../src/engine/generator';
import { MUSCLES, VOLUME_TARGETS, estimateMinutes, plannedVolume } from '../../src/engine/science';
import type { Exercise, GenParams, MuscleId } from '../../src/engine/types';

test('matrice : durée, doublons, nombre de séances, supersets', () => {
  const issues: string[] = [];
  for (const variation of ['core', 'same', 'varied'] as const) for (const goal of Object.keys(G.GOALS) as GenParams['goal'][]) for (const days of [2, 3, 4, 5, 6])
    for (const duration of [45, 60, 90]) for (const equipment of ['gym', 'db', 'bw'] as const) for (const volume of ['efficient', 'optimal', 'high'] as const) {
      const p: GenParams = { goal, days, duration, level: 'intermediate', equipment, volume, variation, priorities: ['biceps'], trend: true, seed: 1 };
      const { program } = G.generateProgram(p);
      if (program.days.length !== days) issues.push(`jours ${JSON.stringify(p)}`);
      for (const d of program.days) {
        const names = d.exercises.map((e) => e.name);
        if (names.length < 3) issues.push(`peu d'exercices ${d.name}`);
        if (new Set(names).size !== names.length) issues.push(`doublon ${names}`);
        if (estimateMinutes(d.exercises) > duration + 3) issues.push(`trop long ${d.name}`);
        if (d.exercises[d.exercises.length - 1].superset) issues.push('superset en fin de séance');
      }
    }
  assert.deepEqual(issues, []);
});

test('mode socle : mêmes polyarticulaires principaux à chaque full body', () => {
  const { program } = G.generateProgram({ goal: 'hypertrophy', days: 3, duration: 75, level: 'intermediate', equipment: 'gym', volume: 'optimal', variation: 'core', priorities: [], trend: true, seed: 0 } as GenParams);
  const core = program.days.map((d) => d.exercises.slice(0, 3).map((e) => e.name).sort().join());
  assert.equal(new Set(core).size, 1);
  assert.ok(core[0].includes('Squat barre') && core[0].includes('Développé couché'));
});

test('objectif hypertrophie : pas de soulevé de terre classique', () => {
  const { program } = G.generateProgram({ goal: 'hypertrophy', days: 3, duration: 75, level: 'intermediate', equipment: 'gym', volume: 'optimal', variation: 'same', priorities: [], trend: true, seed: 0 } as GenParams);
  assert.ok(!program.days.flatMap((d) => d.exercises).some((e) => e.name === 'Soulevé de terre'));
});

test('alternatives : même mouvement d\'abord, filtrées par matériel', () => {
  const ex = { name: 'Extension triceps au-dessus de la tête', slot: 'triceps', muscles: ['triceps' as const] };
  const alts = G.alternativesFor(ex, { equipment: 'db' });
  assert.ok(alts.length > 0);
  assert.ok(alts.every((a) => a.def.equip !== 'gym'));
  assert.ok(alts[0].sameMove);
});

test('remplacement libre : muscles devinés depuis le nom', () => {
  const ex: Exercise = { id: 'a', name: 'Curl barre EZ', sets: 3, repMin: 10, repMax: 15, rest: 90, type: 'isolation', muscles: ['biceps'], slot: 'biceps', increment: 1, startWeight: 0, rir: null, note: '', superset: false };
  const r = G.swapExercise(ex, { goal: 'hypertrophy' }, null, 'Leg curl assis');
  assert.deepEqual(r.muscles, ['hams']);
  assert.equal(r.sets, 3);
});

test('muscles prioritaires : volume jamais en baisse, en hausse s\'il est sous l\'objectif', () => {
  const issues: string[] = [];
  for (const equipment of ['gym', 'db'] as const) for (const days of [2, 3, 4, 5, 6]) for (const duration of [45, 60, 90])
    for (const volume of ['efficient', 'optimal', 'high'] as const) for (const m of Object.keys(MUSCLES) as MuscleId[]) {
      const base: GenParams = { goal: 'hypertrophy', days, duration, level: 'intermediate', equipment, volume, variation: 'core', priorities: [], trend: true, seed: 0 };
      const a = plannedVolume(G.generateProgram(base).program, days).vol[m];
      const b = plannedVolume(G.generateProgram({ ...base, priorities: [m] }).program, days).vol[m];
      const T = VOLUME_TARGETS[volume];
      const goal = Math.min(T.max, T.min + 4);
      if (b < a || (a < goal && !(b > a))) issues.push(`${equipment} ${days}j ${duration}min ${volume} ${m} : ${a} → ${b}`);
    }
  assert.deepEqual(issues, []);
});

test('priorités : les muscles laissés sous la cible sont signalés', () => {
  const { notes } = G.generateProgram({ goal: 'hypertrophy', days: 2, duration: 45, level: 'intermediate', equipment: 'gym', volume: 'optimal', variation: 'core', priorities: ['shoulders'], trend: true, seed: 0 });
  assert.ok(notes.some((n) => n.level === 'good' && /Muscles prioritaires/.test(n.text)));
  assert.ok(notes.some((n) => n.level === 'warn' && /sous ta cible/.test(n.text)));
});
