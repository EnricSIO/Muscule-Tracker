/* Saisie rapide : un programme écrit en texte libre, une ligne par exercice.
   Le nom suffit ; « 4x8 », « 3x8-12 », « 4 séries de 10 » ou « 60 kg » sont repris s'ils sont là.
   Tout le reste (muscles, type, repos, effort, progression) est déduit par l'app. */
import { inferBodyweight, inferExercise } from './science';
import type { ExType, MuscleId } from './types';

export interface QuickLine {
  name: string;
  sets: number;
  repMin: number;
  repMax: number;
  /** Charge écrite dans la ligne (kg), sinon 0 : l'app la demande à la première séance. */
  weight: number;
  muscles: MuscleId[];
  type: ExType;
  increment: number;
  bw: boolean;
  bwFactor: number;
  /** Séries et reps choisies par l'app (rien d'écrit dans la ligne). */
  defaults: boolean;
}

/** Fourchette par défaut : 6–10 sur les polyarticulaires, 10–15 en isolation. */
export const DEFAULT_SCHEME: Record<ExType, { sets: number; repMin: number; repMax: number }> = {
  compound: { sets: 3, repMin: 6, repMax: 10 },
  isolation: { sets: 3, repMin: 10, repMax: 15 },
};

/** Pas de progression habituel : 2,5 kg sur les polyarticulaires, 1 kg en isolation. */
export const defaultIncrement = (type: ExType) => (type === 'isolation' ? 1 : 2.5);

const n = (s: string | undefined) => (s === undefined ? NaN : parseFloat(s.replace(',', '.')));

export function parseQuickLine(raw: string): QuickLine | null {
  // Puces, numéros (« 1. », « 2) », « - »), espaces
  let s = raw.replace(/^\s*(?:[-–•*·]+|\d+\s*[.)])\s*/, '').trim();
  if (!s || !/[a-zà-ÿ]/i.test(s)) return null;
  let sets = NaN, repMin = NaN, repMax = NaN, weight = 0;
  const range = String.raw`(\d+)(?:\s*(?:-|–|à|a)\s*(\d+))?`;
  // « 4x8 », « 4 x 8-12 », « 4×8 », « 4*8 »
  const sx = new RegExp(String.raw`(\d+)\s*[x×*]\s*${range}(?:\s*reps?)?`, 'i');
  // « 4 séries de 8 », « 4 séries de 8 à 12 reps »
  const sd = new RegExp(String.raw`(\d+)\s*s[ée]ries?\s*(?:de\s*)?${range}(?:\s*(?:reps?|r[ée]p[ée]titions?))?`, 'i');
  const m = sx.exec(s) || sd.exec(s);
  if (m) {
    sets = n(m[1]); repMin = n(m[2]); repMax = m[3] ? n(m[3]) : NaN;
    s = s.replace(m[0], ' ');
  }
  const w = /(\d+(?:[.,]\d+)?)\s*kg\b/i.exec(s);
  if (w) { weight = n(w[1]); s = s.replace(w[0], ' '); }
  // Séparateurs restants en fin ou en début de nom (« Squat : », « Squat - », « (…) » vide)
  const name = s.replace(/\(\s*\)/g, ' ').replace(/\s{2,}/g, ' ').replace(/^[\s:,;–-]+|[\s:,;–@-]+$/g, '').trim();
  if (!name) return null;
  const inf = inferExercise(name);
  const type: ExType = inf?.type || 'compound';
  const def = DEFAULT_SCHEME[type];
  const defaults = !m;
  if (!m) { sets = def.sets; repMin = def.repMin; repMax = def.repMax; }
  sets = Math.min(10, Math.max(1, Math.round(sets) || def.sets));
  repMin = Math.max(1, Math.round(repMin) || def.repMin);
  // Un seul nombre de reps (« 4x8 ») : la fourchette s'ouvre de 2 reps pour la double progression
  // (la charge monte quand toutes les séries atteignent le haut de la fourchette)
  repMax = Number.isFinite(repMax) ? Math.round(repMax) : repMin + 2;
  if (repMax < repMin) [repMin, repMax] = [repMax, repMin];
  const bwf = inferBodyweight(name);
  return { name, sets, repMin, repMax, weight: weight > 0 ? weight : 0, muscles: inf?.muscles || [], type,
    increment: defaultIncrement(type), bw: bwf > 0, bwFactor: bwf || 1, defaults };
}

export function parseQuickText(text: string): QuickLine[] {
  return text.split(/\r?\n/).map(parseQuickLine).filter((x): x is QuickLine => !!x);
}
