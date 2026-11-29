'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load');

const G = load(['science.js', 'generator.js']);

test('matrice : durée, doublons, nombre de séances, supersets', () => {
  const issues = [];
  for (const variation of ['core', 'same', 'varied']) for (const goal of Object.keys(G.GOALS)) for (const days of [2, 3, 4, 5, 6])
    for (const duration of [45, 60, 90]) for (const equipment of ['gym', 'db', 'bw']) for (const volume of ['efficient', 'optimal', 'high']) {
      const p = { goal, days, duration, level: 'intermediate', equipment, volume, variation, priorities: ['biceps'], trend: true, seed: 1 };
      const { program } = G.generateProgram(p);
      if (program.days.length !== days) issues.push(`jours ${JSON.stringify(p)}`);
      for (const d of program.days) {
        const names = d.exercises.map((e) => e.name);
        if (names.length < 3) issues.push(`peu d'exercices ${d.name}`);
        if (new Set(names).size !== names.length) issues.push(`doublon ${names}`);
        if (G.estimateMinutes(d.exercises) > duration + 3) issues.push(`trop long ${d.name}`);
        if (d.exercises[d.exercises.length - 1].superset) issues.push('superset en fin de séance');
      }
    }
  assert.deepEqual(issues, []);
});

test('mode socle : mêmes polyarticulaires principaux à chaque full body', () => {
  const { program } = G.generateProgram({ goal: 'hypertrophy', days: 3, duration: 75, level: 'intermediate', equipment: 'gym', volume: 'optimal', variation: 'core', priorities: [], trend: true, seed: 0 });
  const core = program.days.map((d) => d.exercises.slice(0, 3).map((e) => e.name).sort().join());
  assert.equal(new Set(core).size, 1);
  assert.ok(core[0].includes('Squat barre') && core[0].includes('Développé couché'));
});

test('objectif hypertrophie : pas de soulevé de terre classique', () => {
  const { program } = G.generateProgram({ goal: 'hypertrophy', days: 3, duration: 75, level: 'intermediate', equipment: 'gym', volume: 'optimal', variation: 'same', priorities: [], trend: true, seed: 0 });
  assert.ok(!program.days.flatMap((d) => d.exercises).some((e) => e.name === 'Soulevé de terre'));
});

test('alternatives : même mouvement d\'abord, filtrées par matériel', () => {
  const ex = { name: 'Extension triceps au-dessus de la tête', slot: 'triceps', muscles: ['triceps'] };
  const alts = G.alternativesFor(ex, { equipment: 'db' });
  assert.ok(alts.length > 0);
  assert.ok(alts.every((a) => a.def.equip !== 'gym'));
  assert.ok(alts[0].sameMove);
});

test('remplacement libre : muscles devinés depuis le nom', () => {
  const ex = { id: 'a', name: 'Curl barre EZ', sets: 3, repMin: 10, repMax: 15, rest: 90, type: 'isolation', muscles: ['biceps'], slot: 'biceps' };
  const r = G.swapExercise(ex, { goal: 'hypertrophy' }, null, 'Leg curl assis');
  assert.deepEqual([...r.muscles], ['hams']);
  assert.equal(r.sets, 3);
});
