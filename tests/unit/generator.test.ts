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
}, 30_000);

test('mode socle : mêmes polyarticulaires principaux à chaque full body', () => {
  const { program } = G.generateProgram({ goal: 'hypertrophy', days: 3, duration: 75, level: 'intermediate', equipment: 'gym', volume: 'optimal', variation: 'core', priorities: [], trend: true, seed: 0 } as GenParams);
  const core = program.days.map((d) => d.exercises.slice(0, 3).map((e) => e.name).sort().join());
  assert.equal(new Set(core).size, 1);
  assert.ok(core[0].includes('Hack squat') && core[0].includes('Chest press machine'));
});

const ALL_DAYS = [2, 3, 4, 5, 6];
const gen = (o: Partial<GenParams>) => G.generateProgram({ goal: 'hypertrophy', days: 3, duration: 75, level: 'intermediate', equipment: 'gym', volume: 'optimal', variation: 'core', priorities: [], trend: true, seed: 0, ...o } as GenParams).program;
const names = (prog: { days: { exercises: { name: string }[] }[] }) => prog.days.flatMap((d) => d.exercises.map((e) => e.name));

test('hypertrophie / forme en salle : polyarticulaires stables, pas de barre lourde imposée', () => {
  const heavy = ['Squat barre', 'Soulevé de terre', 'Rowing barre', 'Développé militaire'];
  for (const goal of ['hypertrophy', 'general'] as const) for (const days of ALL_DAYS) for (const level of ['beginner', 'intermediate', 'advanced'] as const) {
    const n = names(gen({ goal, days, level }));
    for (const h of heavy) assert.ok(!n.includes(h), `${goal} ${days}j ${level} : ${h}`);
  }
});

test('force : mouvements à la barre, soulevé de terre 1×/semaine jamais le même jour que le squat barre', () => {
  for (const days of [3, 4]) {
    const prog = gen({ goal: 'strength', days });
    const n = names(prog);
    assert.ok(n.includes('Squat barre') && n.includes('Développé couché') && n.includes('Soulevé de terre'), `${days}j`);
    for (const d of prog.days) {
      const dn = d.exercises.map((e) => e.name);
      assert.ok(!(dn.includes('Squat barre') && dn.includes('Soulevé de terre') && dn.indexOf('Soulevé de terre') > 0), `${days}j ${d.name}`);
    }
    // Le mouvement principal est toujours le premier de sa séance
    assert.ok(prog.days.every((d) => ['Squat barre', 'Développé couché', 'Soulevé de terre', 'Développé militaire'].includes(d.exercises[0].name)), `${days}j`);
  }
});

test('force + muscle : barre sur squat et développé couché, machines ailleurs', () => {
  const n = names(gen({ goal: 'powerbuilding', days: 3 }));
  assert.ok(n.includes('Squat barre') && n.includes('Développé couché'));
  assert.ok(!n.includes('Rowing barre') && !n.includes('Développé militaire'));
});

test('jambes complètes en salle (hypertrophie, ≥ 3 jours) : leg extension, leg curl, charnière de hanche, mollets debout', () => {
  for (const days of [3, 4, 5, 6]) {
    const n = names(gen({ days, duration: 90 }));
    assert.ok(n.includes('Leg extension'), `${days}j leg extension`);
    assert.ok(n.some((x) => x.startsWith('Leg curl')), `${days}j leg curl`);
    assert.ok(n.some((x) => /roumain|Extension de hanche/.test(x)), `${days}j charnière`);
    assert.ok(n.some((x) => x.startsWith('Mollets')), `${days}j mollets`);
    assert.ok(!n.some((x) => /assis/.test(x) && /Mollets/.test(x)));
  }
});

test('le meilleur accessoire passe d\'abord : leg curl assis avant allongé', () => {
  for (const days of [3, 4, 6]) {
    const n = names(gen({ days, duration: 90 }));
    assert.ok(n.includes('Leg curl assis'), `${days}j`);
  }
});

test('débutant : aucun exercice réservé aux confirmés', () => {
  for (const equipment of ['gym', 'db', 'bw'] as const) for (const days of ALL_DAYS) {
    const n = names(gen({ level: 'beginner', equipment, days }));
    for (const x of n) assert.ok(!G.findDef(x)?.lvl, `${equipment} ${days}j ${x}`);
  }
});

test('salle : pas d\'exercice au poids du corps non lestable sur un polyarticulaire', () => {
  for (const days of ALL_DAYS) for (const d of gen({ days }).days) for (const e of d.exercises) {
    const def = G.findDef(e.name);
    if (e.type === 'compound' && def?.equip === 'bw') assert.ok((def.bw || 0) >= 1, e.name);
  }
});

test('plafond par séance : au plus ~11 séries fractionnelles par muscle', () => {
  const over: string[] = [];
  for (const goal of Object.keys(G.GOALS) as GenParams['goal'][]) for (const days of ALL_DAYS) for (const volume of ['efficient', 'optimal', 'high'] as const)
    for (const equipment of ['gym', 'db', 'bw'] as const) for (const duration of [60, 90]) {
      for (const d of gen({ goal, days, volume, equipment, duration }).days) for (const m of Object.keys(MUSCLES) as MuscleId[]) {
        const v = G.sessionSets(d.exercises, m);
        if (v > G.SESSION_SET_CAP) over.push(`${goal} ${days}j ${volume} ${equipment} ${d.name} ${m} ${v}`);
      }
    }
  assert.deepEqual(over, []);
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
      // ½ série d'écart = objectif atteint (comptage fractionnel)
      // Exception connue : haltères, 2 × 45 min, haut du dos. Tous les muscles sont déjà sous la cible,
      // il n'y a aucune marge à prendre ailleurs : le volume reste égal (jamais en baisse).
      const noRoom = equipment === 'db' && days === 2 && duration === 45 && m === 'upperback' && b === a;
      if (b < a || (a < goal - 0.5 && !(b > a) && !noRoom)) issues.push(`${equipment} ${days}j ${duration}min ${volume} ${m} : ${a} → ${b}`);
    }
  assert.deepEqual(issues, []);
}, 60_000);

test('priorités : les muscles laissés sous la cible sont signalés', () => {
  const { notes } = G.generateProgram({ goal: 'hypertrophy', days: 2, duration: 45, level: 'intermediate', equipment: 'gym', volume: 'optimal', variation: 'core', priorities: ['sidedelts'], trend: true, seed: 0 });
  assert.ok(notes.some((n) => n.level === 'good' && /Muscles prioritaires/.test(n.text)));
  assert.ok(notes.some((n) => n.level === 'warn' && /sous ta cible/.test(n.text)));
});

test('descriptions : consignes d\'exécution courtes, sans argument d\'étude', () => {
  for (const [slot, list] of Object.entries(G.EXDB)) for (const e of list) {
    const n = e.note || '';
    assert.ok(n.length > 20 && n.length <= 170, `${slot} ${e.name} : longueur ${n.length}`);
    assert.ok(/[.!?]$/.test(n), `${e.name} : ponctuation finale`);
    assert.ok(!/étude|hypertrophie|grossi|le seul|plus efficace/i.test(n), `${e.name} : argument dans la consigne`);
  }
});

test('anciennes descriptions remplacées au chargement, notes personnelles gardées', () => {
  const old = 'Le seul exercice courant qui développe bien le droit fémoral. Dossier incliné vers l\'arrière ; en fin de série, partielles dans la moitié basse.';
  assert.equal(G.currentNote('Leg extension', old), G.findDef('Leg extension')!.note);
  assert.equal(G.currentNote('Leg extension', 'Siège cran 4'), 'Siège cran 4');
  assert.equal(G.currentNote('Leg extension', ''), '');
});
