/* Réglages par défaut (partagés par l'app et le serveur). */
import type { Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  engine: 'science',
  goal: 'hypertrophy',
  daysPerWeek: 3,
  logRir: true,
  barWeight: 20,
  plates: [25, 20, 15, 10, 5, 2.5, 1.25],
  rest: 120, // repos par défaut (mode classique)
  deloadAfter: 2,
  deloadPct: 10,
  sound: true,
  deload: null,
  cycle: null,
  lastDeloadAt: 0,
  deloadSnooze: 0,
  goals: [],
  bodyWeight: null,
  volumeTarget: 'optimal',
  failureMode: 'off',
  autoCalib: true,
  rirBiasResetAt: 0,
  coachLog: [],
};
