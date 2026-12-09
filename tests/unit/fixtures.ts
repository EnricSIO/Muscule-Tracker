/* Données de test partagées : un petit programme, des séances, un contexte du coach. */
import type { Ctx } from '../../src/engine/coach';
import { DEFAULT_SETTINGS } from '../../src/engine/settings';
import type { Exercise, Program, Session, SetLog, Settings } from '../../src/engine/types';

export const DAY = 864e5;
export const NOW = Date.UTC(2026, 11, 7, 18);

export const ex = (id: string, name: string, o: Partial<Exercise> = {}): Exercise => ({
  id, name, sets: 3, repMin: 6, repMax: 10, increment: 2.5, startWeight: 60, rest: null, rir: null, note: '',
  muscles: ['chest'], type: 'compound', superset: false, ...o,
});

/** Séance A « Push » : développé couché, dips (lestés, en superset), extension triceps. Séance B « Pull » : rowing. */
export const program = (): Program => ({
  id: 'p', name: 'Test', musclesRev: 2,
  days: [
    { id: 'A', name: 'Push', exercises: [
      ex('bench', 'Développé couché'),
      ex('dips', 'Dips', { bw: true, startWeight: 0, superset: true }),
      ex('ext', 'Extension triceps poulie haute', { type: 'isolation', muscles: ['triceps'], repMin: 10, repMax: 15, increment: 1 }),
    ] },
    { id: 'B', name: 'Pull', exercises: [ex('row', 'Rowing barre', { muscles: ['upperback'] })] },
  ],
} as Program);

export const ctx = (sessions: Session[] = [], settings: Partial<Settings> = {}): Ctx => ({
  program: program(), sessions, settings: { ...DEFAULT_SETTINGS, bodyWeight: 80, ...settings }, now: NOW,
});

/** Une séance avec un seul exercice. `sets` : [charge, reps, rir?] par série. */
export function session(id: string, daysAgo: number, exId: string, name: string, sets: [number, number, number?][], o: Partial<Session> = {}): Session {
  const date = NOW - daysAgo * DAY;
  const log = sets.map(([weight, reps, rir]): SetLog => (rir === undefined ? { weight, reps } : { weight, reps, rir }));
  return { id, dayId: 'A', dayName: 'Push', date, end: date + 3600e3, notes: '', entries: [{ exId, name, sets: log }], ...o };
}

/** Séance de développé couché : n séries identiques. */
export const benchSession = (id: string, daysAgo: number, w: number, reps = 8, rir = 2, n = 3, dayId = 'A'): Session =>
  session(id, daysAgo, 'bench', 'Développé couché', Array.from({ length: n }, () => [w, reps, rir] as [number, number, number]),
    { dayId, dayName: dayId === 'A' ? 'Push' : 'Pull' });
