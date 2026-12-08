import { describe, expect, it } from 'vitest';
import { buildWatchPlan, catchUp, fromWatch, serverCtx, sessionFromRow, sessionToRow, validateWatchSession, type WatchSession } from '../../src/engine/watch';
import { computeTarget, type Ctx } from '../../src/engine/coach';
import { DEFAULT_SETTINGS } from '../../src/engine/settings';
import type { Exercise, Program, Session } from '../../src/engine/types';

const DAY = 864e5;
const NOW = Date.UTC(2026, 11, 7, 18);

const ex = (id: string, name: string, o: Partial<Exercise> = {}): Exercise => ({
  id, name, sets: 3, repMin: 6, repMax: 10, increment: 2.5, startWeight: 60, rest: null, rir: null, note: '',
  muscles: ['chest'], type: 'compound', superset: false, ...o,
});
const program = (): Program => ({
  id: 'p', name: 'Test', musclesRev: 2,
  days: [
    { id: 'A', name: 'Push', exercises: [ex('bench', 'Développé couché'), ex('dips', 'Dips', { bw: true, startWeight: 0, superset: true }), ex('ext', 'Extension triceps poulie haute', { type: 'isolation', muscles: ['triceps'], repMin: 10, repMax: 15, increment: 1 })] },
    { id: 'B', name: 'Pull', exercises: [ex('row', 'Rowing barre', { muscles: ['upperback'] })] },
  ],
} as Program);
const ctx = (sessions: Session[] = [], settings = {}): Ctx => ({
  program: program(), sessions, settings: { ...DEFAULT_SETTINGS, bodyWeight: 80, ...settings }, now: NOW,
});
const benchSession = (id: string, t: number, w: number, reps = 8, dayId = 'A'): Session => ({
  id, dayId, dayName: dayId === 'A' ? 'Push' : 'Pull', date: t, end: t + 3600e3, notes: '',
  entries: [{ exId: 'bench', name: 'Développé couché', sets: [1, 2, 3].map(() => ({ weight: w, reps, rir: 2 })) }],
});
const ws = (o: Partial<WatchSession> = {}): WatchSession => ({
  v: 1, id: `w-${NOW - DAY}`, dayId: 'A', dayName: 'Push', start: NOW - DAY, end: NOW - DAY + 3000e3,
  entries: [{ exId: 'bench', name: 'Développé couché', sets: [{ weight: 82.5, reps: 8 }, { weight: 82.5, reps: 8 }] }],
  ...o,
});

describe('plan pour la montre', () => {
  it('séance suivante, cibles identiques à l\'app, supersets, lest', () => {
    const c = ctx([benchSession('s1', NOW - 3 * DAY, 80, 10, 'B')]);
    const plan = buildWatchPlan(c)!;
    expect(plan.v).toBe(1);
    expect(plan.dayId).toBe('A'); // après une séance B, on revient à A
    expect(plan.ex.map((e) => e.id)).toEqual(['bench', 'dips', 'ext']);
    const t = computeTarget(c, c.program.days[0].exercises[0]);
    expect(plan.ex[0].sets.map((s) => s.r)).toEqual(t.reps);
    expect(plan.ex[0].sets[0].w).toBe(t.weight);
    expect(plan.ex[1].bw).toBe(true);
    expect(plan.ex[1].ss).toBe('B');
    expect(plan.ex[2].ss).toBe('B');
    expect(plan.ex[0].ss).toBeNull();
    expect(plan.ex[2].inc).toBe(1);
    expect(plan.ex[0].rest).toBeGreaterThan(60);
    expect(JSON.stringify(plan).length).toBeLessThan(8000);
  });

  it('ne modifie pas le contexte reçu', () => {
    const c = ctx([{ ...benchSession('w-1', NOW - DAY, 80), source: 'watch', deload: true }], { deload: { left: 2 } });
    const before = JSON.stringify(c);
    buildWatchPlan(c);
    expect(JSON.stringify(c)).toBe(before);
  });

  it('aucun programme → null', () => {
    const c = ctx();
    c.program.days = [];
    expect(buildWatchPlan(c)).toBeNull();
  });

  it('décharge : moins de séries, signalée', () => {
    const plan = buildWatchPlan(ctx([benchSession('s1', NOW - 3 * DAY, 80)], { deload: { left: 2 } }))!;
    expect(plan.deload).toBe(true);
    expect(plan.ex[0].sets.length).toBe(2);
  });
});

describe('séance reçue de la montre', () => {
  it('valide le format', () => {
    expect(validateWatchSession(ws())).toBeNull();
    expect(validateWatchSession({ ...ws(), v: 2 })).toBe('version');
    expect(validateWatchSession({ ...ws(), id: 'abc' })).toBe('id');
    expect(validateWatchSession({ ...ws(), end: NOW - 2 * DAY })).toBe('dates');
    expect(validateWatchSession(ws({ entries: [{ exId: 'bench', sets: [{ weight: 'x' as unknown as number, reps: 8 }] }] }))).toBe('set');
    expect(validateWatchSession(null)).toBe('body');
  });

  it('devient une séance de l\'app, avec records et nom du programme', () => {
    const c = ctx([benchSession('s1', NOW - 5 * DAY, 80)]);
    const s = fromWatch(c, ws({ hr: { avg: 120, max: 165 }, entries: [
      { exId: 'bench', sets: [{ weight: 82.5, reps: 8, rir: 2 }] }, { exId: 'dips', sets: [] },
    ] }));
    expect(s.source).toBe('watch');
    expect(s.entries).toEqual([{ exId: 'bench', name: 'Développé couché', sets: [{ weight: 82.5, reps: 8, rir: 2 }] }]);
    expect(s.prs?.[0]?.name).toBe('Développé couché');
    expect(s.hr).toEqual({ avg: 120, max: 165 });
    expect(c.sessions.length).toBe(1); // contexte intact
  });

  it('la séance suivante tient compte de la séance montre', () => {
    const c = ctx([benchSession('s1', NOW - 5 * DAY, 80)]);
    const s = fromWatch(c, ws());
    c.sessions.push(s);
    expect(buildWatchPlan(c)!.dayId).toBe('B');
  });

  it('catchUp : décharge décomptée une seule fois, séance marquée comme appliquée', () => {
    const w = { ...benchSession('w-1', NOW - DAY, 80), source: 'watch' as const, deload: true, prs: [] };
    const c = ctx([benchSession('s1', NOW - 5 * DAY, 80), w], { deload: { left: 2 } });
    catchUp(c);
    expect(c.settings.deload).toEqual({ left: 1 });
    expect(c.settings.watchApplied).toEqual(['w-1']);
    catchUp(c);
    expect(c.settings.deload).toEqual({ left: 1 });
    expect(c.sessions.map((s) => s.id)).toEqual(['s1', 'w-1']);
  });

  it('aller-retour base de données', () => {
    const s: Session = { ...benchSession('w-1', NOW, 80), source: 'watch', hr: { avg: 110 }, deload: true, prs: [] };
    const back = sessionFromRow(sessionToRow(s, 'u'));
    expect(back).toEqual(s);
    // Séance de l'app : pas de colonnes montre (compatible avec une base pas encore migrée)
    const row = sessionToRow(benchSession('s', NOW, 80), 'u');
    expect('source' in row || 'hr' in row || 'deload' in row).toBe(false);
    const c = serverCtx({ program: program(), settings: {} }, [row], NOW);
    expect(c.settings.engine).toBe('science');
  });
});

describe('fichier de la fonction serveur', () => {
  it('engine.js (généré) donne le même plan que le code source', async () => {
    // @ts-expect-error fichier JS généré, sans types
    const bundle = await import('../../supabase/functions/watch/engine.js');
    const c = ctx([benchSession('s1', NOW - 3 * DAY, 80, 10, 'B')]);
    expect(bundle.buildWatchPlan(c)).toEqual(buildWatchPlan(c));
  });
});

describe('charge réglée à la main', () => {
  it('prime sur le calcul jusqu\'à la séance suivante', () => {
    const c = ctx([benchSession('s1', NOW - 3 * DAY, 80, 8, 'B')]);
    const bench = c.program.days[0].exercises[0];
    bench.setWeight = { w: 90, at: NOW - DAY };
    const t = computeTarget(c, bench);
    expect(t.weight).toBe(90);
    expect(t.kind).toBe('manual');
    expect(buildWatchPlan(c)!.ex[0].sets[0].w).toBe(90);
    // Une séance faite après le réglage : l'app reprend son calcul
    c.sessions.push(benchSession('s2', NOW - DAY / 2, 90));
    expect(computeTarget(c, bench).kind).not.toBe('manual');
  });
});

describe('séries ajoutées après une séance', () => {
  it('une série de plus ne fait pas baisser la charge', () => {
    const c = ctx([benchSession('s1', NOW - 3 * DAY, 80, 8, 'B')]);
    const bench = c.program.days[0].exercises[0];
    const w0 = computeTarget(c, bench).weight;
    bench.sets = 4;
    bench.setsChange = { at: NOW - DAY, before: 3 };
    const t = computeTarget(c, bench);
    expect(t.weight).toBe(w0);
    expect(t.reps.length).toBe(4);
    // Sans le repère, la 4e série « manquante » passerait pour un échec
    delete bench.setsChange;
    expect(computeTarget(c, bench).kind).toBe('retry');
  });
});

describe('même exercice dans deux séances', () => {
  const twoDays = (rangeB: [number, number]) => {
    const c = ctx();
    c.program.days[1].exercises.push(ex('benchB', 'Développé couché', { repMin: rangeB[0], repMax: rangeB[1] }));
    return c;
  };
  const sess = (id: string, t: number, dayId: 'A' | 'B', w: number, reps: number) => ({
    id, dayId, dayName: dayId === 'A' ? 'Push' : 'Pull', date: t, end: t + 3600e3, notes: '',
    entries: [{ exId: dayId === 'A' ? 'bench' : 'benchB', name: 'Développé couché', sets: [1, 2, 3].map(() => ({ weight: w, reps, rir: 2 })) }],
  });

  it('même fourchette : une seule progression, quelle que soit la séance', () => {
    const c = twoDays([6, 10]);
    c.sessions.push(sess('a1', NOW - 4 * DAY, 'A', 80, 8), sess('b1', NOW - 2 * DAY, 'B', 82.5, 9));
    const a = computeTarget(c, c.program.days[0].exercises[0]);
    // A part de la dernière perf, faite en B (82,5 kg)
    expect(a.weight).toBeGreaterThanOrEqual(82.5);
  });

  it('autre fourchette : B suit la progression de A en pourcentage', () => {
    const c = twoDays([12, 15]);
    c.sessions.push(sess('a1', NOW - 10 * DAY, 'A', 80, 8), sess('b1', NOW - 9 * DAY, 'B', 60, 12));
    const before = computeTarget(c, c.program.days[1].exercises[1]);
    // A progresse nettement (80 → 87,5 kg pour les mêmes reps)
    c.sessions.push(sess('a2', NOW - 4 * DAY, 'A', 85, 8), sess('a3', NOW - 2 * DAY, 'A', 87.5, 8));
    const after = computeTarget(c, c.program.days[1].exercises[1]);
    expect(after.weight).toBeGreaterThan(before.weight);
    expect(after.weight).toBeLessThanOrEqual(67.5); // plafonné : pas un saut irréaliste
    expect(after.msg).toMatch(/autre séance/);
  });

  it('sans séance ailleurs entre-temps : rien ne change', () => {
    const c = twoDays([12, 15]);
    c.sessions.push(sess('a1', NOW - 9 * DAY, 'A', 80, 8), sess('b1', NOW - 2 * DAY, 'B', 60, 12));
    expect(computeTarget(c, c.program.days[1].exercises[1]).msg).not.toMatch(/autre séance/);
  });
});
