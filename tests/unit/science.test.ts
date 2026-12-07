import { test } from 'vitest';
import assert from 'node:assert/strict';

import * as S from '../../src/engine/science';
import type { Exercise, HistItem } from '../../src/engine/types';
const ex: Exercise = { note: '', superset: false, rest: null, id: 'x', name: 'Développé couché', sets: 3, repMin: 6, repMax: 10, increment: 2.5, startWeight: 40, muscles: ['chest'], type: 'compound', rir: null };
const settings = { goal: 'hypertrophy' as const };
type Row = [number, number, number?, boolean?];
const H = (...sessions: Row[][]): HistItem[] => sessions.map((sets, i) => ({
  session: { date: Date.now() - (i + 1) * 3 * 864e5 },
  entry: { sets: sets.map(([weight, reps, rir, fail]) => ({ weight, reps, ...(rir === undefined ? {} : { rir }), ...(fail ? { fail: true } : {}) })) },
}));

test('première séance : charge de départ, bas de fourchette', () => {
  const t = S.scienceTarget(ex, [], settings);
  assert.equal(t.kind, 'start');
  assert.equal(t.weight, 40);
  assert.deepEqual(t.reps, [6, 6, 6]);
});

test('dans la fourchette, RIR conforme : +1 rep à charge égale', () => {
  const t = S.scienceTarget(ex, H([[80, 8, 2], [80, 8, 2], [80, 7, 2]]), settings);
  assert.equal(t.kind, 'reps');
  assert.equal(t.weight, 80);
  assert.deepEqual(t.reps, [9, 9, 8]);
});

test('trop facile : charge recalculée à la hausse, plafonnée à +10 %', () => {
  const t = S.scienceTarget(ex, H([[80, 8, 5], [80, 8, 4], [80, 8, 4]]), settings);
  assert.equal(t.kind, 'up');
  assert.ok(t.weight > 80 && t.weight <= 88);
});

test('haut de fourchette : nouvelle charge calculée depuis le 1RM', () => {
  const t = S.scienceTarget(ex, H([[80, 10, 2], [80, 10, 2], [80, 10, 2]]), settings);
  assert.equal(t.kind, 'up');
  assert.deepEqual(t.reps, [6, 6, 6]);
  assert.ok(t.weight >= 82.5);
});

test('haut de fourchette mais plus dur que prévu : on consolide', () => {
  const t = S.scienceTarget({ ...ex, rir: 3 }, H([[80, 10, 1], [80, 10, 1], [80, 10, 1]]), settings);
  assert.equal(t.kind, 'retry');
  assert.equal(t.weight, 80);
});

test('reps manquées nettement : charge recalée à la baisse', () => {
  const t = S.scienceTarget(ex, H([[80, 4, 0], [80, 4, 0], [80, 3, 0]]), settings);
  assert.equal(t.kind, 'down');
  assert.ok(t.weight < 80);
});

test('poids du corps : le lest est calculé sur la charge totale', () => {
  const bwEx = { ...ex, name: 'Tractions', repMin: 5, repMax: 8 };
  const t = S.scienceTarget(bwEx, H([[10, 8, 2], [10, 8, 2], [10, 8, 2]]), settings, 75);
  assert.equal(t.kind, 'up');
  assert.equal(t.weight, 15); // 85 kg total à 8 reps @2 → ~91 kg total pour 5 reps @2 (Epley recalé, k = 35)
  assert.match(t.msg, /de lest/);
});

test('ajustement en direct : série très facile → charge plus haute', () => {
  const r = S.liveAdjust(ex, { weight: 80, reps: 8, rir: 5 }, 8, settings);
  assert.ok(r && r.weight > 80);
  assert.equal(S.liveAdjust(ex, { weight: 80, reps: 8, rir: 2 }, 8, settings), null);
});

test('inférence des muscles depuis le nom', () => {
  assert.deepEqual(S.inferExercise('Leg curl assis')?.muscles, ['hams']);
  assert.equal(S.inferExercise('Curl marteau')?.muscles[0], 'biceps');
  assert.equal(S.inferExercise('Extension triceps poulie')?.muscles[0], 'triceps');
  assert.equal(S.inferExercise('Leg extension')?.muscles[0], 'quads');
  assert.equal(S.inferExercise('Truc inconnu'), null);
  assert.equal(S.inferBodyweight('Tractions lestées'), 1);
  assert.equal(S.inferBodyweight('Pompes'), 0.65);
});

test('repos effectif en superset alterné', () => {
  const exs = [{ superset: true, rest: 75, type: 'compound' as const }, { rest: 75, type: 'compound' as const }];
  assert.deepEqual(S.effectiveRests(exs), [190, 190]);
});

test('temps limité : retire l\'isolation avant les polyarticulaires', () => {
  const exs = [
    { sets: 4, rest: 180, type: 'compound' as const }, { sets: 3, rest: 150, type: 'compound' as const },
    { sets: 3, rest: 90, type: 'isolation' as const }, { sets: 3, rest: 90, type: 'isolation' as const },
  ];
  const fit = S.fitToTime(exs, 30);
  assert.ok(fit.minutes <= 30);
  assert.ok(fit.sets[2] <= 2 && fit.sets[3] <= 2);
  assert.ok(fit.sets[0] >= 2 && fit.sets[1] >= 2);
});

test('projection d\'objectif', () => {
  const now = Date.now();
  const pts = [0, 1, 2, 3, 4, 5].map((i) => ({ t: now - (40 - i * 7) * 864e5, v: 90 + i }));
  const pr = S.projectGoal(pts, 100, now);
  assert.ok((pr.eta || 0) > now);
  assert.equal(S.projectGoal(pts, 90, now).reached, true);
});

test('décharge conseillée quand plusieurs exercices baissent', () => {
  assert.ok(S.deloadAdvice([{ trend: 'down', plateauWeeks: 0 }, { trend: 'down', plateauWeeks: 0 }, { trend: 'up', plateauWeeks: 0 }], 3));
  assert.equal(S.deloadAdvice([{ trend: 'up', plateauWeeks: 0 }, { trend: 'flat', plateauWeeks: 0 }], 3), null);
});

test('zones de volume selon la cible', () => {
  assert.equal(S.volumeZone(6, { volumeTarget: 'efficient' }), 'good');
  assert.equal(S.volumeZone(6, { volumeTarget: 'optimal' }), 'low');
});

test('dernière série à l\'échec : ne fait pas baisser la charge', () => {
  // 2 séries à RIR 2 + une dernière à l'échec : effort conforme → progression normale
  const t = S.scienceTarget(ex, H([[80, 8, 2], [80, 8, 2], [80, 10, 0, true]]), settings);
  assert.equal(t.kind, 'reps');
  assert.equal(t.weight, 80);
  // Sans le marqueur "échec", la même séance paraîtrait plus dure que prévu
  const t2 = S.scienceTarget(ex, H([[80, 8, 2], [80, 8, 1], [80, 8, 0]]), settings);
  assert.notEqual(t2.kind, 'up');
});

test('haut de fourchette avec une dernière série à l\'échec : la charge monte', () => {
  const t = S.scienceTarget(ex, H([[80, 10, 2], [80, 10, 2], [80, 12, 0, true]]), settings);
  assert.equal(t.kind, 'up');
});

test('calibration du RIR : biais médian, rétréci avec peu de mesures', () => {
  assert.equal(S.computeRirBias([]).bias, 0);
  // estime 1 RIR à 10 reps, fait 13 au total → réel 3 → biais +2
  const one = S.computeRirBias([{ weight: 10, est: 1, at: 10, reps: 13 }]);
  assert.equal(one.bias, 0); // une seule mesure : pas de correction
  const many = S.computeRirBias([1, 2, 3, 4, 5, 6].map(() => ({ weight: 10, est: 1, at: 10, reps: 13 })));
  assert.equal(many.n, 6);
  assert.equal(many.bias, 1.5); // 2 × 6/8 = 1,5
});

test('biais appliqué : un RIR noté 2 par quelqu\'un qui sous-estime de 2 vaut 4', () => {
  S.setRirBias(2);
  const t = S.scienceTarget(ex, H([[80, 8, 2], [80, 8, 2], [80, 8, 2]]), settings);
  S.setRirBias(0);
  assert.equal(t.kind, 'up'); // corrigé à RIR 4 → "trop facile"
});

test('relance après plateau : nouvelle fourchette, charge recalculée depuis le 1RM', () => {
  const changed = { ...ex, repMin: 10, repMax: 15, rangeChangedAt: Date.now() - 864e5 };
  const t = S.scienceTarget(changed, H([[80, 8, 2], [80, 8, 2], [80, 8, 2]]), settings);
  assert.equal(t.kind, 'reset');
  assert.deepEqual(t.reps, [10, 10, 10]);
  assert.ok(t.weight < 80 && t.weight >= 65); // 1RM ~101 kg → ~72,5 kg pour 10 reps @2
});

test('perdre 1 rep sur les dernières séries n\'est pas un échec (fatigue normale)', () => {
  const t = S.scienceTarget(ex, H([[80, 6, 2], [80, 5, 2], [80, 5, 2]]), settings);
  assert.equal(t.kind, 'reps');
  assert.equal(t.weight, 80);
  const bad = S.scienceTarget(ex, H([[80, 5, 1], [80, 5, 1], [80, 4, 0]]), settings);
  assert.ok(['retry', 'down'].includes(bad.kind));
});

test('au-delà de 12 reps, RIR moins fiable : il faut plus de marge pour monter la charge', () => {
  const hi: Exercise = { ...ex, repMin: 12, repMax: 20, type: 'isolation' };
  const t = S.scienceTarget(hi, H([[20, 14, 3], [20, 14, 3], [20, 14, 3]]), settings); // RIR cible 1, +2 seulement
  assert.equal(t.kind, 'reps');
  const t2 = S.scienceTarget(hi, H([[20, 14, 4], [20, 14, 4], [20, 14, 4]]), settings); // +3 : trop facile
  assert.equal(t2.kind, 'up');
});

test('objectif force : un mouvement principal fait 1×/semaine est signalé', () => {
  const day = (id: string, name: string) => ({ id, name: id, exercises: [{ ...ex, id: id + name, name }] });
  const r = S.analyzeProgram({ days: [day('A', 'Squat'), day('B', 'Développé couché')] }, { daysPerWeek: 2, goal: 'strength' });
  assert.ok(r.tips.some((t) => t.text.includes('Squat') && t.text.includes('2 fois par semaine')));
});

test('objectif force : polyarticulaire en superset ou après de l\'isolation signalé', () => {
  const iso: Exercise = { ...ex, id: 'i', name: 'Curl', type: 'isolation', muscles: ['biceps'], rest: 90 };
  const sq: Exercise = { ...ex, id: 's', name: 'Squat', muscles: ['quads'], rest: 180 };
  const r = S.analyzeProgram({ days: [{ id: 'A', name: 'A', exercises: [iso, sq] }] }, { daysPerWeek: 3, goal: 'strength' });
  assert.ok(r.tips.some((t) => t.text.includes('Squat') && t.text.includes('placé après')));
  const ss = S.analyzeProgram({ days: [{ id: 'A', name: 'A', exercises: [{ ...sq, superset: true, rest: 90 }, { ...ex, id: 'b', rest: 90 }] }] }, { daysPerWeek: 3, goal: 'strength' });
  assert.ok(ss.tips.some((t) => t.text.includes('en superset')));
});

test('presse à cuisses : plus de reps au même % du 1RM (Nuzzo 2024)', () => {
  assert.equal(S.repsK({ name: 'Presse à cuisses' }), S.LEG_PRESS_K);
  assert.equal(S.repsK({ name: 'Squat' }), S.EPLEY_K);
  // 10 → 5 reps : la hausse de charge est plus faible à la presse qu'au squat
  const up = (name: string) => S.sci.loadFor(S.sci.e1rm(100, 10, 0, S.repsK({ name })), 5, 0, S.repsK({ name }));
  assert.ok(up('Presse à cuisses') < up('Squat'));
});

test('muscles : tirages verticaux = dorsaux, rowings = haut du dos, soulevé de terre = 3 muscles', () => {
  const m = (n: string) => S.inferExercise(n)?.muscles;
  assert.equal(m('Tractions')?.[0], 'lats');
  assert.equal(m('Tirage vertical prise neutre')?.[0], 'lats');
  assert.equal(m('Rowing barre prise large')?.[0], 'upperback');
  assert.equal(m('Tirage horizontal poulie')?.[0], 'upperback');
  assert.equal(m('Rowing haltère unilatéral')?.[0], 'lats');
  assert.deepEqual(m('Soulevé de terre'), ['glutes', 'hams', 'upperback']);
  assert.equal(m('Développé militaire')?.[0], 'frontdelts');
  assert.equal(m('Élévations latérales haltères')?.[0], 'sidedelts');
  assert.equal(m('Élévations frontales')?.[0], 'frontdelts');
  assert.equal(m('Face pull')?.[0], 'reardelts');
  assert.equal(m('Oiseau haltères')?.[0], 'reardelts');
  assert.equal(m('Shrug haltères')?.[0], 'upperback');
  assert.equal(m('Pompes')?.[0], 'chest');
  assert.equal(m('Pompes piquées (pike)')?.[0], 'frontdelts');
});

test('muscles : conversion des anciens « Dos » et « Épaules » selon l\'exercice', () => {
  assert.deepEqual(S.migrateMuscles(['back', 'biceps'], 'Tractions'), ['lats', 'biceps']);
  assert.deepEqual(S.migrateMuscles(['back', 'biceps'], 'Rowing barre'), ['upperback', 'biceps']);
  assert.deepEqual(S.migrateMuscles(['shoulders', 'back'], 'Face pull'), ['reardelts', 'upperback']);
  assert.deepEqual(S.migrateMuscles(['shoulders', 'triceps'], 'Développé militaire'), ['frontdelts', 'triceps']);
  assert.deepEqual(S.migrateMuscles(['chest', 'triceps', 'shoulders'], 'Développé couché'), ['chest', 'triceps', 'frontdelts']);
  assert.deepEqual(S.migrateMuscles(['glutes', 'hams', 'back'], 'Soulevé de terre'), ['glutes', 'hams', 'upperback']);
  // Nom inconnu : dorsaux et épaules latérales par défaut
  assert.deepEqual(S.migrateMuscles(['back', 'shoulders'], 'Mon exercice'), ['lats', 'sidedelts']);
  // Déjà à jour : inchangé
  assert.deepEqual(S.migrateMuscles(['lats', 'biceps'], 'Tractions'), ['lats', 'biceps']);
});

test('muscles : listes limitées à 2 muscles complétées, choix personnels gardés', () => {
  // Soulevé de terre enregistré [Ischios, Haut du dos] : les fessiers manquaient
  assert.deepEqual(S.completeMuscles(['hams', 'upperback'], 'Soulevé de terre'), ['hams', 'upperback', 'glutes']);
  assert.deepEqual(S.completeMuscles(['hams', 'upperback'], 'Soulevé de terre à la trap barre'), ['hams', 'upperback', 'glutes', 'quads']);
  assert.deepEqual(S.inferExercise('Trap bar deadlift')?.muscles, ['glutes', 'quads', 'hams', 'upperback']);
  // Liste qui s'écarte de la bibliothèque : choix de l'utilisateur, inchangée
  assert.deepEqual(S.completeMuscles(['hams', 'abs'], 'Soulevé de terre'), ['hams', 'abs']);
  // Nom inconnu : inchangée
  assert.deepEqual(S.completeMuscles(['chest'], 'Mon exercice'), ['chest']);
});

test('volume : une traction compte pour les dorsaux, pas comme un rowing', () => {
  const v = S.volumeByMuscle([{ name: 'Tractions', sets: [{ weight: 0, reps: 8, rir: 2 }, { weight: 0, reps: 8, rir: 2 }] }], () => null);
  assert.equal(v.lats, 2); assert.equal(v.upperback, 1); assert.equal(v.biceps, 1); assert.equal(v.reardelts, 0);
  const r = S.volumeByMuscle([{ name: 'Rowing prise large', sets: [{ weight: 50, reps: 10, rir: 2 }, { weight: 50, reps: 10, rir: 2 }] }], () => null);
  assert.equal(r.upperback, 2); assert.equal(r.lats, 1); assert.equal(r.reardelts, 1);
});
