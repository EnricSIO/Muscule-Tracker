/*
 * Coach : plateaux, cycles, fin de séance, supersets.
 * (Le calcul des charges séance par séance est dans charges.test.ts.)
 */
import { describe, expect, it } from 'vitest';
import {
  applyDeload, autoAdjustPlateaus, computeTarget, groupLabels, nextDay, planFor, processSession, type Ctx,
} from '../../src/engine/coach';
import { startOfWeek } from '../../src/state/format';
import { DAY, NOW, benchSession, ctx, session } from './fixtures';

const bench = (c: Ctx) => c.program.days[0].exercises[0];
/** 6 séances hebdomadaires : un record il y a 5 semaines, puis plus rien. */
const plateau = () => [benchSession('p0', 35, 80, 8), ...[28, 21, 14, 7, 1].map((d, i) => benchSession(`p${i + 1}`, d, 77.5, 8))];

describe('plateaux', () => {
  it('plus de record depuis 3 semaines : nouvelle fourchette de reps, notée dans le journal du coach', () => {
    const c = ctx(plateau());
    expect(autoAdjustPlateaus(c)).toBe(1);
    expect(bench(c)).toMatchObject({ repMin: 10, repMax: 15, baseRange: [6, 10], autoStage: 1 });
    expect(c.settings.coachLog[0]).toMatchObject({ kind: 'range', day: 'Push' });
    expect(c.settings.coachLog[0].prev?.repMin).toBe(6); // annulable : l'exercice d'avant est gardé
    // Pas deux fois de suite : on attend 4 semaines
    expect(autoAdjustPlateaus(c)).toBe(0);
  });

  it('plateau qui persiste après la nouvelle fourchette : variante du même mouvement, charge prudente', () => {
    const c = ctx(plateau());
    bench(c).autoStage = 1;
    expect(autoAdjustPlateaus(c)).toBe(1);
    const nx = bench(c);
    expect(nx.name).not.toBe('Développé couché');
    expect(nx.autoFrom).toBe('Développé couché');
    expect(nx.startWeight).toBeGreaterThan(0);
    expect(nx.startWeight).toBeLessThan(80);
    expect(c.settings.coachLog[0].kind).toBe('swap');
    // La 1re séance de la variante l'annonce
    expect(computeTarget(c, nx).msg).toMatch(/Nouvelle variante/);
  });

  it('mode classique : pas d\'ajustement automatique', () => {
    expect(autoAdjustPlateaus(ctx(plateau(), { engine: 'classic' }))).toBe(0);
  });

  it('la cible signale le plateau avant d\'agir', () => {
    expect(computeTarget(ctx(plateau()), bench(ctx(plateau()))).plateau).toBeGreaterThanOrEqual(3);
  });
});

describe('cycles (périodisation)', () => {
  // Blocs en hypertrophie : 4 semaines de volume, 3 de force, 1 de décharge
  const inWeek = (week: number) => ({ cycle: { mode: 'block' as const, start: startOfWeek(NOW) - week * 7 * DAY } });

  it('semaine de force après le volume : nouvelle phase, charge recalculée depuis le 1RM', () => {
    const hist = [session('v1', 8, 'bench', 'Développé couché', [[70, 10, 2], [70, 10, 2], [70, 10, 2]])];
    hist[0].entries[0].ph = 'vol';
    const c = ctx(hist, inWeek(4));
    const plan = planFor(c, bench(c))!;
    expect(plan.key).toBe('force');
    const t = computeTarget(c, bench(c), plan);
    expect(t.kind).toBe('phase');
    expect(t.weight).toBeGreaterThan(70); // moins de reps → plus lourd
    expect(t.reps.every((r) => r === plan.repMin)).toBe(true);
  });

  it('semaine de décharge du cycle : moitié des séries', () => {
    const c = ctx([benchSession('s1', 3, 80)], inWeek(7));
    const plan = planFor(c, bench(c))!;
    expect(plan.deload).toBe(true);
    const t = computeTarget(c, bench(c), plan);
    expect(t.kind).toBe('deload');
    expect(t.msg).toMatch(/décharge du cycle/);
  });

  it('sans cycle : pas de plan', () => {
    expect(planFor(ctx(), bench(ctx()))).toBeNull();
  });
});

describe('fin de séance', () => {
  it('records calculés, séance ajoutée à l\'historique', () => {
    const c = ctx([benchSession('s1', 7, 80, 8)]);
    const s = benchSession('s2', 0, 85, 8);
    const r = processSession(c, s);
    expect(r.prs.map((p) => p.name)).toEqual(['Développé couché']);
    expect(s.prs).toBe(r.prs);
    expect(c.sessions.map((x) => x.id)).toEqual(['s1', 's2']);
  });

  it('décharge : décomptée à chaque séance de décharge, puis terminée', () => {
    const c = ctx([], { deload: { left: 2 } });
    expect(applyDeload(c, { deload: true })).toBe(false);
    expect(c.settings.deload).toEqual({ left: 1 });
    expect(applyDeload(c, { deload: true })).toBe(true);
    expect(c.settings.deload).toBeNull();
    expect(c.settings.lastDeloadAt).toBe(NOW);
    expect(applyDeload(c, {})).toBe(false);
  });

  it('séance suivante : celle d\'après la dernière faite, en boucle', () => {
    expect(nextDay(ctx())?.id).toBe('A');
    expect(nextDay(ctx([benchSession('s1', 1, 80)]))?.id).toBe('B');
    expect(nextDay(ctx([benchSession('s1', 1, 80, 8, 2, 3, 'B')]))?.id).toBe('A');
  });
});

describe('mode classique : échecs répétés', () => {
  it('une séance ratée : même charge ; deux de suite : −10 %', () => {
    const miss = (id: string, d: number) => session(id, d, 'bench', 'Développé couché', [[80, 5], [80, 5], [80, 4]]);
    expect(computeTarget(ctx([miss('m1', 3)], { engine: 'classic' }), bench(ctx())).kind).toBe('retry');
    const c = ctx([miss('m1', 6), miss('m2', 3)], { engine: 'classic' });
    expect(computeTarget(c, bench(c))).toMatchObject({ kind: 'deload', weight: 72.5 });
  });
});

describe('supersets', () => {
  it('libellés : lettre par groupe, numéro dans le groupe', () => {
    expect(groupLabels([{ superset: false }, { superset: true }, { superset: false }, { superset: false }])).toEqual(['A', 'B1', 'B2', 'C']);
  });
});
