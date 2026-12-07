import { test } from 'vitest';
import assert from 'node:assert/strict';
import { parseQuickLine, parseQuickText } from '../../src/engine/quick';

test('saisie rapide : le nom seul suffit, séries et reps par défaut selon le type', () => {
  const a = parseQuickLine('Développé couché')!;
  assert.equal(a.name, 'Développé couché');
  assert.deepEqual([a.sets, a.repMin, a.repMax, a.defaults], [3, 6, 10, true]);
  assert.deepEqual(a.muscles, ['chest', 'triceps', 'frontdelts']);
  const b = parseQuickLine('Élévations latérales')!;
  assert.deepEqual([b.sets, b.repMin, b.repMax, b.type, b.increment], [3, 10, 15, 'isolation', 1]);
});

test('saisie rapide : formats de séries, reps et charge', () => {
  const p = (s: string) => { const x = parseQuickLine(s)!; return [x.name, x.sets, x.repMin, x.repMax, x.weight]; };
  assert.deepEqual(p('Squat 4x8'), ['Squat', 4, 8, 10, 0]);
  assert.deepEqual(p('Squat 4 x 6-8'), ['Squat', 4, 6, 8, 0]);
  assert.deepEqual(p('- Rowing barre : 3×10 à 12'), ['Rowing barre', 3, 10, 12, 0]);
  assert.deepEqual(p('1. Curl biceps 3 séries de 12 reps'), ['Curl biceps', 3, 12, 14, 0]);
  assert.deepEqual(p('Développé couché 4x5 80 kg'), ['Développé couché', 4, 5, 7, 80]);
  assert.deepEqual(p('Presse à cuisses 3x12-10 @ 120,5kg'), ['Presse à cuisses', 3, 10, 12, 120.5]);
});

test('saisie rapide : lignes vides ou sans nom ignorées, poids du corps reconnu', () => {
  const l = parseQuickText('Tractions 4x6\n\n   \n3x10\n• Dips');
  assert.deepEqual(l.map((x) => x.name), ['Tractions', 'Dips']);
  assert.equal(l[0].bw, true);
  assert.equal(parseQuickLine('Mon exercice bizarre')!.muscles.length, 0);
});
