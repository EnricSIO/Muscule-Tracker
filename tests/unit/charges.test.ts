/*
 * Calcul des charges : les règles du coach, scénario par scénario.
 * Chaque test se lit comme une règle. Toute modification du moteur doit les respecter
 * (ou changer la règle ici, consciemment).
 *
 * Développé couché : 3 × 6–10 reps, RIR visé 2, hausse de charge 2,5 kg.
 */
import { describe, expect, it } from 'vitest';
import { computeTarget, type Ctx } from '../../src/engine/coach';
import { DAY, NOW, benchSession, ctx, ex, session } from './fixtures';

const bench = (c: Ctx) => c.program.days[0].exercises[0];
const target = (c: Ctx) => computeTarget(c, bench(c));

describe('progression de base (double progression + RIR)', () => {
  it('première séance : charge de départ du programme, bas de la fourchette', () => {
    const t = target(ctx());
    expect(t).toMatchObject({ kind: 'start', weight: 60, reps: [6, 6, 6] });
  });

  it('dans la fourchette, effort visé : même charge, +1 rep par série', () => {
    const t = target(ctx([benchSession('s1', 3, 80, 8, 2)]));
    expect(t).toMatchObject({ kind: 'reps', weight: 80, reps: [9, 9, 9] });
  });

  it('haut de la fourchette partout à l\'effort visé : charge en hausse, retour au bas de la fourchette', () => {
    const t = target(ctx([benchSession('s1', 3, 80, 10, 2)]));
    expect(t.kind).toBe('up');
    expect(t.weight).toBeGreaterThan(80);
    expect(t.weight).toBeLessThanOrEqual(88); // hausse plafonnée à +10 %
    expect(t.reps).toEqual([6, 6, 6]);
  });

  it('trop facile (RIR 5 pour 2 visé) : charge en hausse tout de suite', () => {
    const t = target(ctx([benchSession('s1', 3, 80, 8, 5)]));
    expect(t.kind).toBe('up');
    expect(t.weight).toBeGreaterThan(80);
  });

  it('une série ratée sous la fatigue : même charge, on consolide', () => {
    const t = target(ctx([session('s1', 3, 'bench', 'Développé couché', [[80, 6, 1], [80, 4, 0], [80, 4, 0]])]));
    expect(t).toMatchObject({ kind: 'retry', weight: 80 });
  });

  it('bas de la fourchette raté à l\'échec : charge nettement trop lourde, on allège tout de suite', () => {
    const t = target(ctx([benchSession('s1', 3, 80, 5, 0)]));
    expect(t.kind).toBe('down');
    expect(t.weight).toBeLessThan(80);
  });

  it('reps manquées deux séances de suite : on allège', () => {
    const t = target(ctx([benchSession('s1', 6, 80, 5, 0), benchSession('s2', 3, 80, 5, 0)]));
    expect(t.kind).toBe('down');
    expect(t.weight).toBeLessThan(80);
    expect(t.weight).toBeGreaterThanOrEqual(68); // baisse plafonnée à −15 %
  });

  it('une rep de moins sur les séries suivantes est normale (fatigue)', () => {
    const t = target(ctx([session('s1', 3, 'bench', 'Développé couché', [[80, 7, 2], [80, 6, 2], [80, 5, 2]])]));
    expect(t.kind).not.toBe('down');
    expect(t.weight).toBe(80);
  });

  it('biais de RIR (calibration) : un RIR noté 2 par quelqu\'un qui sous-estime de 2 compte comme 4', () => {
    const c = ctx([benchSession('s1', 3, 80, 8, 2)]);
    c.rirBias = 2;
    expect(target(c).kind).toBe('up');
  });
});

describe('volume : nombre de séries', () => {
  it('une série ajoutée après une séance : même charge (la séance d\'avant comptait 3 séries)', () => {
    const c = ctx([benchSession('s1', 3, 80, 8, 2)]);
    const w0 = target(c).weight;
    bench(c).sets = 4;
    bench(c).setsChange = { at: NOW - DAY, before: 3 };
    expect(target(c)).toMatchObject({ weight: w0, reps: [9, 9, 9, 9] });
  });

  it('moins de séries que la dernière fois : seules les premières séries comptent', () => {
    // 4 séries la dernière fois (autre séance, même fourchette) : les 2 dernières, sous la fatigue, ratées
    const c = ctx([session('s1', 3, 'bench', 'Développé couché', [[80, 10, 2], [80, 10, 2], [80, 6, 0], [80, 5, 0]])]);
    bench(c).sets = 2;
    const t = target(c);
    // Avec 2 séries prévues, les 2 premières (10 reps à RIR 2) décident : on monte
    expect(t.kind).toBe('up');
    expect(t.weight).toBeGreaterThan(80);
    // Avec 4 séries prévues, les séries ratées freinent
    bench(c).sets = 4;
    expect(target(c).weight).toBeLessThanOrEqual(80);
  });
});

describe('même exercice dans plusieurs séances', () => {
  const twoDays = (rangeB: [number, number], sets = 3) => {
    const c = ctx();
    c.program.days[1].exercises.push(ex('benchB', 'Développé couché', { repMin: rangeB[0], repMax: rangeB[1], sets }));
    return c;
  };
  const benchB = (c: Ctx) => c.program.days[1].exercises[1];
  const inB = (id: string, daysAgo: number, w: number, reps: number) =>
    session(id, daysAgo, 'benchB', 'Développé couché', [[w, reps, 2], [w, reps, 2], [w, reps, 2]], { dayId: 'B', dayName: 'Pull' });

  it('même fourchette : une seule progression, d\'après la dernière fois, quelle que soit la séance', () => {
    const c = twoDays([6, 10]);
    c.sessions.push(benchSession('a1', 4, 80, 8), inB('b1', 2, 82.5, 9));
    expect(target(c).weight).toBeGreaterThanOrEqual(82.5);
  });

  it('même fourchette, moins de séries en B : B profite des 2 premières séries de A', () => {
    const c = twoDays([6, 10], 2);
    c.sessions.push(session('a1', 2, 'bench', 'Développé couché', [[80, 10, 2], [80, 10, 2], [80, 7, 0], [80, 6, 0]]));
    const t = computeTarget(c, benchB(c));
    expect(t.kind).toBe('up');
    expect(t.weight).toBeGreaterThan(80);
    expect(t.reps).toHaveLength(2);
  });

  it('autre fourchette : B suit la progression de A en pourcentage, plafonnée', () => {
    const c = twoDays([12, 15]);
    c.sessions.push(benchSession('a1', 10, 80, 8), inB('b1', 9, 60, 12));
    const before = computeTarget(c, benchB(c));
    c.sessions.push(benchSession('a2', 4, 85, 8), benchSession('a3', 2, 87.5, 8));
    const after = computeTarget(c, benchB(c));
    expect(after.weight).toBeGreaterThan(before.weight);
    expect(after.weight).toBeLessThanOrEqual(67.5);
    expect(after.msg).toMatch(/autre séance/);
  });

  it('autre fourchette, rien de fait ailleurs depuis : pas d\'ajustement', () => {
    const c = twoDays([12, 15]);
    c.sessions.push(benchSession('a1', 9, 80, 8), inB('b1', 2, 60, 12));
    expect(computeTarget(c, benchB(c)).msg).not.toMatch(/autre séance/);
  });
});

describe('réglages à la main', () => {
  it('charge réglée à la main : elle prime jusqu\'à la séance suivante', () => {
    const c = ctx([benchSession('s1', 3, 80)]);
    bench(c).setWeight = { w: 90, at: NOW - DAY };
    expect(target(c)).toMatchObject({ kind: 'manual', weight: 90 });
    c.sessions.push(benchSession('s2', 0.5, 90));
    expect(target(c).kind).not.toBe('manual');
  });

  it('fourchette de reps changée : charge recalculée depuis le 1RM (plus légère pour plus de reps)', () => {
    const c = ctx([benchSession('s1', 3, 80, 8)]);
    Object.assign(bench(c), { repMin: 12, repMax: 15, rangeChangedAt: NOW - DAY });
    const t = target(c);
    expect(t.kind).toBe('reset');
    expect(t.weight).toBeLessThan(80);
    expect(t.reps).toEqual([12, 12, 12]);
  });
});

describe('vie réelle', () => {
  it('reprise après 5 semaines sans l\'exercice : −8 % et bas de la fourchette', () => {
    const t = target(ctx([benchSession('s1', 35, 80, 8)]));
    expect(t.kind).toBe('down');
    expect(t.weight).toBeCloseTo(72.5, 5); // 80 × 0,92 = 73,6 → arrondi au pas de 2,5
    expect(t.reps).toEqual([6, 6, 6]);
  });

  it('décharge : moitié des séries, même charge, plus de reps en réserve', () => {
    const t = target(ctx([benchSession('s1', 3, 80, 8)], { deload: { left: 2 } }));
    expect(t.kind).toBe('deload');
    expect(t.reps).toHaveLength(2);
    expect(t.rir).toBe(4);
  });

  it('exercice lesté : la cible est le lest, le calcul compte le poids du corps', () => {
    const c = ctx([session('s1', 3, 'dips', 'Dips', [[10, 10, 2], [10, 10, 2], [10, 10, 2]])]);
    const t = computeTarget(c, c.program.days[0].exercises[1]);
    expect(t.kind).toBe('up');
    // +10 % maximum sur la charge totale (80 kg de corps + 10 kg) : le lest monte de quelques kilos, pas de 10 %
    expect(t.weight).toBeGreaterThan(10);
    expect(t.weight).toBeLessThanOrEqual(19);
  });
});

describe('mode classique (sans RIR)', () => {
  it('haut de la fourchette partout : + la hausse de charge fixe', () => {
    const t = target(ctx([benchSession('s1', 3, 80, 10)], { engine: 'classic' }));
    expect(t).toMatchObject({ kind: 'up', weight: 82.5, reps: [6, 6, 6] });
  });

  it('moins de séries que la dernière fois : seules les premières comptent aussi', () => {
    const c = ctx([session('s1', 3, 'bench', 'Développé couché', [[80, 10], [80, 10], [80, 6], [80, 5]])], { engine: 'classic' });
    bench(c).sets = 2;
    expect(target(c)).toMatchObject({ kind: 'up', weight: 82.5 });
  });
});
