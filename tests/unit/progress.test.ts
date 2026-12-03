import { test } from 'vitest';
import assert from 'node:assert/strict';
import * as P from '../../src/engine/progress';
import type { Session } from '../../src/engine/types';

const DAY = 86400000;
const T0 = new Date(2026, 0, 5, 18).getTime(); // un lundi
const mk = (i: number, d: number, w: number, prs = 0, name = 'Développé couché'): Session => ({
  id: `s${i}`, dayId: null, dayName: 'A', date: T0 + d * DAY, end: T0 + d * DAY + 60 * 60000, notes: '',
  entries: [{ exId: 'x', name, sets: [{ weight: w, reps: 5, rir: 2 }, { weight: w, reps: 5, rir: 2 }] }],
  prs: Array.from({ length: prs }, () => ({ name, value: w, before: w - 1 })) as Session['prs'],
});
const best = (e: Session['entries'][number]) => Math.max(...e.sets.map((s) => s.weight * (1 + s.reps / 35)));

test('paliers : franchis à la bonne séance, série de semaines et meilleure série', () => {
  // 10 séances : semaines 0,1,2 (3 séances/sem.), puis un trou, puis semaine 5
  const days = [0, 2, 4, 7, 9, 11, 14, 16, 18, 35];
  const ss = days.map((d, i) => mk(i, d, 60 + i * 2, i === 3 ? 1 : 0));
  const r = P.progressSummary(ss, { best, now: T0 + 36 * DAY, bodyWeight: 70 });
  const get = (id: string) => r.milestones.find((m) => m.id === id)!;
  assert.equal(get('sessions-1').sessionId, 's0');
  assert.equal(get('sessions-10').sessionId, 's9');
  assert.ok(!get('sessions-25').done);
  assert.equal(get('prs-1').sessionId, 's3');
  assert.equal(r.bestStreak, 3);
  assert.equal(r.streak, 1);
  assert.ok(get('streak-2').done && !get('streak-4').done);
  assert.equal(get('time-10').value, 600); // 10 × 60 min
  assert.ok(get('time-10').done);
  // Force relative : 1RM ≈ 78 × 1,143 ≈ 89 kg > 70 kg, < 87,5 (1,25×) ? non : 89 > 87,5
  assert.ok(get('strength-développé couché-1').done);
  assert.ok(!get('strength-développé couché-1.5').done);
  assert.ok(!r.milestones.some((m) => m.id.startsWith('strength-squat')), 'pas de palier pour un exercice jamais fait');
});

test('prochains paliers : un par famille, les plus proches d\'abord', () => {
  const ss = [0, 2, 4, 7, 9, 11, 14, 16].map((d, i) => mk(i, d, 50));
  const r = P.progressSummary(ss, { best, now: T0 + 17 * DAY });
  const next = P.nextMilestones(r.milestones, 10);
  assert.equal(new Set(next.map((m) => m.family)).size, next.length);
  assert.equal(next.find((m) => m.family === 'sessions')!.target, 10);
  for (let i = 1; i < next.length; i++) assert.ok(next[i - 1].value / next[i - 1].target >= next[i].value / next[i].target);
});

test('fenêtres de 30 jours et parcours', () => {
  const ss = [0, 10, 20, 40, 50, 55].map((d, i) => mk(i, d, 50 + i * 5, i === 5 ? 1 : 0));
  const now = T0 + 60 * DAY;
  const w = P.compareWindows(ss, now, 30);
  assert.equal(w.cur.sessions, 3); assert.equal(w.prev.sessions, 3);
  assert.equal(w.cur.prs, 1); assert.equal(w.cur.sets, 6);
  const j = P.journey(ss, best);
  assert.equal(j.length, 1);
  assert.ok(Math.abs(j[0].pct - 50) < 0.01); // 50 → 75 kg
  assert.equal(P.journey(ss.slice(0, 2), best).length, 0, '3 séances minimum');
});

test('équivalent du tonnage', () => {
  assert.equal(P.tonnageEquivalent(500), null);
  assert.equal(P.tonnageEquivalent(1200), 'une voiture citadine');
  assert.equal(P.tonnageEquivalent(18000), "3 éléphants d'Afrique");
  assert.equal(P.tonnageEquivalent(186000), '1,2 baleines bleues');
});
