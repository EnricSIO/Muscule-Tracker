/* ============================================================
   Progrès : paliers, comparaison sur 30 jours, parcours depuis le début.
   Fonctions pures : elles reçoivent les séances et une fonction qui donne le
   1RM estimé d'un exercice de séance.
   ============================================================ */
import type { Entry, Session } from './types';

const DAY = 86400000;
const WEEK = 7 * DAY;

function weekStart(ts: number): number {
  const d = new Date(ts); d.setHours(0, 0, 0, 0);
  return d.getTime() - ((d.getDay() + 6) % 7) * DAY;
}
const prevWeek = (w: number) => weekStart(w - 3 * DAY);
const norm = (s: string) => String(s || '').trim().toLowerCase();
const tonnage = (s: Session) => s.entries.reduce((a, e) => a + e.sets.reduce((b, x) => b + x.weight * x.reps, 0), 0);
/** Durée comptée d'une séance (min) : bornée pour ignorer une séance oubliée ouverte. */
const minutes = (s: Session) => Math.min(180, Math.max(0, (s.end - s.date) / 60000));
const setCount = (s: Session) => s.entries.reduce((a, e) => a + e.sets.length, 0);

export type MilestoneFamily = 'sessions' | 'streak' | 'prs' | 'tonnage' | 'time' | 'strength';

export interface Milestone {
  id: string;
  family: MilestoneFamily;
  label: string;
  /** Valeur atteinte et cible, dans l'unité de `unit`. */
  value: number;
  target: number;
  unit: string;
  done: boolean;
  /** Date et séance où le palier a été franchi. */
  at?: number;
  sessionId?: string;
}

export interface ProgressOptions {
  /** 1RM estimé d'un exercice de séance (0 si non calculable). */
  best: (e: Entry) => number;
  bodyWeight?: number | null;
  now?: number;
}

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);
const tons = (kg: number) => `${(kg / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} t`;

/** Repères de force relative, comptés seulement si l'exercice figure dans l'historique. */
const STRENGTH: { re: RegExp; name: string; ratios: number[] }[] = [
  { re: /^développé couché$/, name: 'Développé couché', ratios: [1, 1.25, 1.5] },
  { re: /^squat barre$/, name: 'Squat barre', ratios: [1, 1.5, 2] },
  { re: /^soulevé de terre$/, name: 'Soulevé de terre', ratios: [1.5, 2, 2.5] },
];
const ratioLabel = (r: number) => (r === 1 ? 'ton poids de corps' : `${r.toLocaleString('fr-FR')} × ton poids de corps`);

export function progressSummary(sessions: Session[], o: ProgressOptions): {
  milestones: Milestone[];
  totals: { sessions: number; prs: number; tonnage: number; minutes: number };
  streak: number;
  bestStreak: number;
} {
  const ss = [...sessions].sort((a, b) => a.date - b.date);
  const now = o.now ?? Date.now();
  // Valeurs cumulées après chaque séance
  const weeks = new Set<number>();
  let prs = 0; let ton = 0; let min = 0; let bestStreak = 0;
  const series = ss.map((s, i) => {
    prs += (s.prs || []).length; ton += tonnage(s); min += minutes(s);
    const w = weekStart(s.date);
    weeks.add(w);
    let k = 0; for (let x = w; weeks.has(x); x = prevWeek(x)) k++;
    bestStreak = Math.max(bestStreak, k);
    return { s, sessions: i + 1, prs, tonnage: ton, minutes: min, streak: k };
  });
  // Série en cours : la semaine actuelle ne la casse pas tant qu'elle n'est pas finie
  let w = weekStart(now); if (!weeks.has(w)) w = prevWeek(w);
  let streak = 0; for (; weeks.has(w); w = prevWeek(w)) streak++;

  const out: Milestone[] = [];
  const add = (family: MilestoneFamily, id: string, label: string, target: number, unit: string, key: 'sessions' | 'prs' | 'tonnage' | 'minutes' | 'streak', value: number) => {
    const hit = series.find((x) => x[key] >= target);
    out.push({ id, family, label, target, unit, value, done: !!hit, at: hit?.s.date, sessionId: hit?.s.id });
  };
  const last = series[series.length - 1];
  for (const n of [1, 10, 25, 50, 100, 150, 200, 300, 500]) add('sessions', `sessions-${n}`, n === 1 ? 'Première séance' : `${n} séances`, n, plural(n, 'séance', 'séances'), 'sessions', last?.sessions || 0);
  for (const n of [2, 4, 8, 12, 26, 52]) add('streak', `streak-${n}`, n === 52 ? 'Un an sans manquer une semaine' : `${n} semaines d'affilée`, n, 'semaines', 'streak', Math.max(streak, bestStreak));
  for (const n of [1, 10, 25, 50, 100, 200]) add('prs', `prs-${n}`, n === 1 ? 'Premier record' : `${n} records`, n, plural(n, 'record', 'records'), 'prs', last?.prs || 0);
  for (const t of [1000, 10000, 50000, 100000, 250000, 500000, 1000000]) add('tonnage', `tonnage-${t}`, `${tons(t)} soulevées au total`, t, 'kg', 'tonnage', last?.tonnage || 0);
  for (const h of [10, 50, 100, 200, 500]) add('time', `time-${h}`, `${h} h d'entraînement`, h * 60, 'min', 'minutes', last?.minutes || 0);

  // Force relative au poids du corps
  const bw = o.bodyWeight && o.bodyWeight > 0 ? o.bodyWeight : 0;
  if (bw) {
    for (const lift of STRENGTH) {
      let run = 0;
      const pts: { s: Session; v: number }[] = [];
      for (const s of ss) {
        if (s.deload) continue;
        for (const e of s.entries) if (lift.re.test(norm(e.name))) { run = Math.max(run, o.best(e)); }
        pts.push({ s, v: run });
      }
      if (!run) continue;
      for (const r of lift.ratios) {
        const target = Math.round(bw * r * 10) / 10;
        const hit = pts.find((x) => x.v >= target);
        out.push({ id: `strength-${norm(lift.name)}-${r}`, family: 'strength', label: `${lift.name} à ${ratioLabel(r)}`, target, unit: 'kg', value: run,
          done: !!hit, at: hit?.s.date, sessionId: hit?.s.id });
      }
    }
  }
  return { milestones: out, totals: { sessions: last?.sessions || 0, prs: last?.prs || 0, tonnage: last?.tonnage || 0, minutes: last?.minutes || 0 }, streak, bestStreak };
}

/** Prochains paliers : le premier non franchi de chaque famille, les plus proches d'abord. */
export function nextMilestones(ms: Milestone[], n = 3): Milestone[] {
  const firsts = new Map<string, Milestone>();
  for (const m of ms) {
    const fam = m.family === 'strength' ? m.id.replace(/-[\d.]+$/, '') : m.family;
    if (!m.done && !firsts.has(fam)) firsts.set(fam, m);
  }
  return [...firsts.values()].sort((a, b) => b.value / b.target - a.value / a.target).slice(0, n);
}

/** Paliers franchis pendant une séance donnée. */
export const milestonesOf = (ms: Milestone[], sessionId: string): Milestone[] => ms.filter((m) => m.sessionId === sessionId);

export interface WindowStats { sessions: number; minutes: number; tonnage: number; sets: number; prs: number }
/** Les `days` derniers jours, et la période de même durée juste avant. */
export function compareWindows(sessions: Session[], now: number, days = 30): { cur: WindowStats; prev: WindowStats } {
  const stat = (a: number, b: number): WindowStats => {
    const list = sessions.filter((s) => s.date >= a && s.date < b);
    return { sessions: list.length, minutes: list.reduce((x, s) => x + minutes(s), 0), tonnage: list.reduce((x, s) => x + tonnage(s), 0),
      sets: list.reduce((x, s) => x + setCount(s), 0), prs: list.reduce((x, s) => x + (s.prs || []).length, 0) };
  };
  return { cur: stat(now - days * DAY, now + 1), prev: stat(now - 2 * days * DAY, now - days * DAY) };
}

export interface JourneyRow { name: string; first: number; best: number; pct: number; since: number; count: number }
/** Première séance contre meilleure performance (1RM estimé), par exercice suivi depuis au moins 2 semaines et 3 séances. */
export function journey(sessions: Session[], best: (e: Entry) => number): JourneyRow[] {
  const map = new Map<string, { name: string; first: number; best: number; since: number; last: number; count: number }>();
  for (const s of [...sessions].sort((a, b) => a.date - b.date)) {
    if (s.deload) continue;
    for (const e of s.entries) {
      const v = best(e);
      if (!(v > 0)) continue;
      const k = norm(e.name);
      const cur = map.get(k);
      if (!cur) map.set(k, { name: e.name, first: v, best: v, since: s.date, last: s.date, count: 1 });
      else { cur.best = Math.max(cur.best, v); cur.last = s.date; cur.count++; cur.name = e.name; }
    }
  }
  return [...map.values()]
    .filter((x) => x.count >= 3 && x.last - x.since >= 14 * DAY)
    .map((x) => ({ name: x.name, first: x.first, best: x.best, pct: (x.best / x.first - 1) * 100, since: x.since, count: x.count }))
    .sort((a, b) => b.pct - a.pct);
}

/** Équivalent parlant d'un tonnage : « environ 31 éléphants d'Afrique ». */
const THINGS: { kg: number; one: string; many: string }[] = [
  { kg: 7_300_000, one: 'une tour Eiffel', many: 'tours Eiffel' },
  { kg: 150_000, one: 'une baleine bleue', many: 'baleines bleues' },
  { kg: 6_000, one: "un éléphant d'Afrique", many: "éléphants d'Afrique" },
  { kg: 1_200, one: 'une voiture citadine', many: 'voitures citadines' },
];
export function tonnageEquivalent(kg: number): string | null {
  const t = THINGS.find((x) => kg >= x.kg);
  if (!t) return null;
  const n = kg / t.kg;
  const shown = n < 10 ? Math.round(n * 10) / 10 : Math.round(n);
  return shown === 1 ? t.one : `${shown.toLocaleString('fr-FR')} ${t.many}`;
}
