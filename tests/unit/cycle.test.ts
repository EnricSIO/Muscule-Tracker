import { describe, expect, it } from 'vitest';
import { cyclePosition, cycleWeeks, exercisePlan, intensityLabel, pctOf1RM, weekSummary } from '../../src/engine/cycle';

const DAY = 864e5, WEEK = 7 * DAY;
// Lundi 0 h UTC simplifié : la fonction « début de semaine » est injectée
const sow = (t: number) => Math.floor(t / WEEK) * WEEK;
const START = 100 * WEEK;
const compound = { type: 'compound' as const, repMin: 6, repMax: 10, sets: 3 };
const iso = { type: 'isolation' as const, repMin: 10, repMax: 15, sets: 3 };

describe('cycles', () => {
  it('blocs : 8 semaines en hypertrophie, 9 en force (avec pic), décharge à la fin', () => {
    const h = cycleWeeks('block', 'hypertrophy');
    expect(h.map((w) => w.phase)).toEqual(['vol', 'vol', 'vol', 'vol', 'force', 'force', 'force', 'deload']);
    const s = cycleWeeks('block', 'strength');
    expect(s.length).toBe(9);
    expect(s.filter((w) => w.phase === 'peak').length).toBe(2);
    expect(cycleWeeks('dup', 'hypertrophy').map((w) => w.phase)).toEqual(['dup', 'dup', 'dup', 'dup', 'deload']);
  });

  it('position : semaine, phase et enchaînement automatique des cycles', () => {
    const c = { mode: 'block' as const, start: START };
    const p0 = cyclePosition(c, 'hypertrophy', START + 2 * DAY, sow);
    expect([p0.week, p0.n, p0.def.phase]).toEqual([0, 1, 'vol']);
    const p5 = cyclePosition(c, 'hypertrophy', START + 5 * WEEK + DAY, sow);
    expect([p5.week, p5.def.phase, p5.def.i]).toEqual([5, 'force', 1]);
    expect(p5.phaseStart).toBe(START + 4 * WEEK);
    const next = cyclePosition(c, 'hypertrophy', START + 9 * WEEK, sow);
    expect([next.week, next.n, next.cycleStart]).toEqual([1, 2, START + 8 * WEEK]);
  });

  it('blocs : fourchette de la phase et effort qui monte de semaine en semaine', () => {
    const c = { mode: 'block' as const, start: START };
    const w1 = exercisePlan(cyclePosition(c, 'hypertrophy', START, sow), compound, 2);
    const w4 = exercisePlan(cyclePosition(c, 'hypertrophy', START + 3 * WEEK, sow), compound, 2);
    expect([w1.repMin, w1.repMax, w1.rir]).toEqual([8, 12, 3]);
    expect(w4.rir).toBe(1);
    const isoW4 = exercisePlan(cyclePosition(c, 'hypertrophy', START + 3 * WEEK, sow), iso, 1);
    expect([isoW4.repMin, isoW4.repMax, isoW4.rir]).toEqual([12, 20, 0]);
    const force = exercisePlan(cyclePosition(c, 'hypertrophy', START + 4 * WEEK, sow), compound, 2);
    expect([force.key, force.repMin, force.repMax]).toEqual(['force', 4, 6]);
    const dl = exercisePlan(cyclePosition(c, 'hypertrophy', START + 7 * WEEK, sow), compound, 2);
    expect(dl.deload).toBe(true);
  });

  it('pic de force : moins d\'isolation, jamais d\'échec planifié sur les polyarticulaires', () => {
    const c = { mode: 'block' as const, start: START };
    const pos = cyclePosition(c, 'strength', START + 7 * WEEK, sow);
    expect(pos.def.phase).toBe('peak');
    const p = exercisePlan(pos, compound, 3);
    expect([p.repMin, p.repMax, p.rir, p.sets]).toEqual([2, 4, 1, 3]);
    expect(exercisePlan(pos, iso, 1).sets).toBe(2);
  });

  it('ondulatoire : lourd → moyen (fourchette du programme) → léger, effort qui monte', () => {
    const c = { mode: 'dup' as const, start: START };
    const pos = cyclePosition(c, 'hypertrophy', START + WEEK, sow);
    const plans = [0, 1, 2, 3].map((k) => exercisePlan(pos, compound, 2, k));
    expect(plans.map((p) => p.key)).toEqual(['heavy', 'medium', 'light', 'heavy']);
    expect([plans[1].repMin, plans[1].repMax, plans[1].rir]).toEqual([6, 10, 2]);
    const w1 = exercisePlan(cyclePosition(c, 'hypertrophy', START, sow), compound, 2, 0);
    const w4 = exercisePlan(cyclePosition(c, 'hypertrophy', START + 3 * WEEK, sow), compound, 2, 0);
    expect([w1.rir, w4.rir]).toEqual([3, 1]);
  });

  it('intensité : % du 1RM cohérent avec les reps et le RIR', () => {
    expect(Math.round(pctOf1RM(5, 0) * 100)).toBe(88); // Nuzzo 2024 : ~5 reps à ~90 %
    expect(intensityLabel(4, 6, 2)).toBe('≈ 81–85 %');
    expect(weekSummary({ phase: 'force', i: 0, len: 3 }).compound).toContain('4–6 reps');
  });
});
