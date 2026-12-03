import { MUSCLES, MAJOR_MUSCLES, VOLUME_TARGETS, estimateMinutes, fitToTime, plannedVolume, inferExercise, inferBodyweight } from './science';
import { uid, isNum } from './util';
import type { Exercise, Program, GenParams, Note, MuscleId, Goal, Equipment, ExType, Variation, Level, Day } from './types';

/** Exercice de la base du générateur. */
export interface ExDef {
  name: string;
  muscles: MuscleId[];
  equip: Equipment;
  type?: ExType;
  main?: boolean;
  trend?: boolean;
  lvl?: number;
  inc: number;
  bw?: number;
  hiRep?: boolean;
  note?: string;
  refs?: string[];
}
type Slot = string;
type GenExercise = Exercise & { trend?: boolean; refs?: string[] };

/* ============================================================
   Générateur de programmes "science-based".
   Dépend de science.js (MUSCLES, estimateMinutes, fitToTime, plannedVolume,
   VOLUME_TARGETS, MAJOR_MUSCLES). Fonctions pures : renvoie un programme.

   Principes :
   - chaque muscle travaillé ≥ 2×/semaine (Schoenfeld 2016) → full body, haut/bas, PPL ;
   - fourchettes de reps selon l'objectif (Schoenfeld 2017 charges lourdes/légères) ;
   - volume ajusté à la cible choisie (efficace / optimale / élevée) ;
   - exercices qui chargent le muscle en position étirée quand c'est pertinent
     (Maeo 2021, Maeo 2023, Pedrosa 2022, Kassiano 2023, Wolf 2023) ;
   - variantes différentes d'une séance à l'autre (Kassiano 2022) ;
   - supersets alternés sur les bras pour gagner du temps (Weakley 2017).
   ============================================================ */

// equip : 'gym' = salle complète, 'db' = haltères + banc (+ barre de traction), 'bw' = poids du corps (+ barre de traction)
// lvl : 0 = accessible débutant, 1 = plutôt intermédiaire/avancé
// main : mouvement de force de référence (barre)
// trend : exercice "science-based" récent (position étirée, etc.)
export const EXDB: Record<Slot, ExDef[]> = {
  squat: [
    { name: 'Squat barre', muscles: ['quads', 'glutes'], equip: 'gym', main: true, inc: 2.5, note: 'Descends au moins à la parallèle, buste gainé.' },
    { name: 'Squat bulgare', muscles: ['quads', 'glutes'], equip: 'db', trend: true, inc: 2, note: 'Pied arrière surélevé, descente profonde : quadriceps et fessier très étirés.', refs: ['wolf2023'] },
    { name: 'Hack squat', muscles: ['quads', 'glutes'], equip: 'gym', inc: 5, note: 'Amplitude maximale, genoux vers l\'avant.' },
    { name: 'Presse à cuisses', muscles: ['quads', 'glutes'], equip: 'gym', inc: 5, note: 'Descends le plus bas possible sans décoller le bassin.' },
    { name: 'Goblet squat', muscles: ['quads', 'glutes'], equip: 'db', inc: 2, note: 'Haltère contre la poitrine, descente profonde.' },
    { name: 'Squat bulgare (poids du corps)', muscles: ['quads', 'glutes'], equip: 'bw', inc: 0, note: 'Pied arrière surélevé, tempo lent (3 s en descente).' },
  ],
  hinge: [
    { name: 'Soulevé de terre roumain', muscles: ['hams', 'glutes', 'back'], equip: 'gym', inc: 2.5, note: 'Hanches en arrière jusqu\'à l\'étirement des ischios, dos neutre.' },
    { name: 'Soulevé de terre', muscles: ['glutes', 'hams', 'back'], equip: 'gym', main: true, inc: 2.5, note: 'Barre collée aux jambes, dos neutre.' },
    { name: 'Hip thrust', muscles: ['glutes', 'hams'], equip: 'gym', inc: 2.5, note: 'Pause 1 s en haut, menton rentré.', refs: ['plotkin2023'] },
    { name: 'Soulevé de terre roumain haltères', muscles: ['hams', 'glutes', 'back'], equip: 'db', inc: 2, note: 'Hanches en arrière jusqu\'à l\'étirement des ischios.' },
    { name: 'Hip thrust haltère', muscles: ['glutes', 'hams'], equip: 'db', inc: 2, note: 'Dos sur le banc, pause en haut.' },
    { name: 'Soulevé de terre roumain unijambe', muscles: ['hams', 'glutes'], equip: 'bw', inc: 0, note: 'Contrôle l\'équilibre, étirement des ischios en bas.' },
  ],
  // Emplacement dédié aux fessiers (utilisé quand ils sont prioritaires)
  glute_iso: [
    { name: 'Hip thrust', muscles: ['glutes', 'hams'], equip: 'gym', type: 'compound', inc: 2.5, note: 'Pause 1 s en haut, menton rentré.', refs: ['plotkin2023'] },
    { name: 'Abduction de hanche à la machine', muscles: ['glutes'], equip: 'gym', inc: 2.5, hiRep: true, note: 'Buste penché vers l\'avant : plus de fessier (moyen et grand).' },
    { name: 'Hip thrust haltère', muscles: ['glutes', 'hams'], equip: 'db', type: 'compound', inc: 2, note: 'Dos sur le banc, pause en haut.' },
    { name: 'Pont fessier unijambe', muscles: ['glutes', 'hams'], equip: 'bw', inc: 0, note: 'Pousse dans le talon, pause 2 s en haut.' },
  ],
  hams_iso: [
    { name: 'Leg curl assis', muscles: ['hams'], equip: 'gym', trend: true, inc: 2.5, note: 'Assis plutôt qu\'allongé : hanche fléchie, ischios plus étirés, plus d\'hypertrophie.', refs: ['maeo2021'] },
    { name: 'Leg curl allongé', muscles: ['hams'], equip: 'gym', inc: 2.5, note: 'Bassin plaqué au banc.' },
    { name: 'Nordic curl (ischios)', muscles: ['hams'], equip: 'bw', lvl: 1, inc: 0, note: 'Descente excentrique la plus lente possible.' },
  ],
  quads_iso: [
    { name: 'Leg extension', muscles: ['quads'], equip: 'gym', trend: true, inc: 2.5, note: 'Dossier incliné vers l\'arrière. En fin de série, ajoute des partielles dans la moitié basse (genou très fléchi).', refs: ['pedrosa2022', 'wolf2023', 'partials2025'] },
    { name: 'Fentes arrière haltères', muscles: ['quads', 'glutes'], equip: 'db', type: 'compound', inc: 2, note: 'Grand pas, genou arrière proche du sol.' },
    { name: 'Sissy squat', muscles: ['quads'], equip: 'bw', lvl: 1, inc: 0, note: 'Genoux vers l\'avant, quadriceps étirés.' },
  ],
  calves: [
    { name: 'Mollets debout', muscles: ['calves'], equip: 'bw', trend: true, inc: 2.5, hiRep: true, note: 'Pause 2 s en bas en étirement complet ; en fin de série, partielles dans la moitié basse.', refs: ['kassiano2023'] },
  ],
  abs: [
    { name: 'Relevé de jambes suspendu', muscles: ['abs'], equip: 'bw', inc: 0, hiRep: true, note: 'Enroule le bassin, sans balancer.' },
    { name: 'Crunch à la poulie', muscles: ['abs'], equip: 'gym', inc: 2.5, hiRep: true, note: 'Enroule la colonne, hanches fixes.' },
    { name: 'Roulette abdominale', muscles: ['abs'], equip: 'bw', lvl: 1, inc: 0, note: 'Gainage strict, ne creuse pas le dos.' },
  ],
  hpush: [
    { name: 'Développé couché', muscles: ['chest', 'triceps', 'shoulders'], equip: 'gym', main: true, inc: 2.5, note: 'Omoplates serrées, barre touche la poitrine.' },
    { name: 'Développé incliné haltères', muscles: ['chest', 'shoulders', 'triceps'], equip: 'db', inc: 2, note: 'Banc à ~30°, descends jusqu\'à l\'étirement des pectoraux.' },
    { name: 'Dips', muscles: ['chest', 'triceps', 'shoulders'], equip: 'bw', lvl: 1, bw: 1, inc: 2.5, note: 'Buste penché vers l\'avant, descente profonde. Lestable.' },
    { name: 'Pompes déficit', muscles: ['chest', 'triceps', 'shoulders'], equip: 'bw', trend: true, bw: 0.65, inc: 0, note: 'Mains sur des poignées ou des haltères pour descendre plus bas que les mains : pectoraux plus étirés.', refs: ['wolf2023', 'ebben2011'] },
    { name: 'Chest press machine', muscles: ['chest', 'triceps', 'shoulders'], equip: 'gym', inc: 5, note: 'Amplitude complète, coudes à ~45°.' },
  ],
  vpush: [
    { name: 'Développé militaire', muscles: ['shoulders', 'triceps'], equip: 'gym', main: true, inc: 2.5, note: 'Debout, fessiers serrés, barre au-dessus de la tête.' },
    { name: 'Développé épaules haltères', muscles: ['shoulders', 'triceps'], equip: 'db', inc: 2, note: 'Assis, descends les haltères au niveau des oreilles.' },
    { name: 'Pompes piquées (pike)', muscles: ['shoulders', 'triceps'], equip: 'bw', inc: 0, note: 'Hanches hautes, tête vers le sol entre les mains.' },
  ],
  hpull: [
    { name: 'Rowing poitrine appuyée', muscles: ['back', 'biceps'], equip: 'db', trend: true, inc: 2, note: 'Buste appuyé sur un banc incliné : pas de triche, le dos fait tout le travail.' },
    { name: 'Rowing barre', muscles: ['back', 'biceps'], equip: 'gym', main: true, inc: 2.5, note: 'Buste à ~45°, tire vers le nombril.' },
    { name: 'Tirage horizontal poulie', muscles: ['back', 'biceps'], equip: 'gym', inc: 2.5, note: 'Laisse les omoplates s\'écarter en avant (étirement), puis serre.' },
    { name: 'Rowing haltère unilatéral', muscles: ['back', 'biceps'], equip: 'db', inc: 2, note: 'Étire bien le dos en bas, tire le coude vers la hanche.' },
    { name: 'Rowing inversé', muscles: ['back', 'biceps'], equip: 'bw', bw: 0.6, inc: 0, note: 'Corps gainé, poitrine vers la barre. Plus dur pieds surélevés.' },
    { name: 'Rowing inversé prise large', muscles: ['back', 'shoulders'], equip: 'bw', bw: 0.6, inc: 0, note: 'Coudes ouverts à 90° : haut du dos et arrière d\'épaule.' },
  ],
  vpull: [
    { name: 'Tractions', muscles: ['back', 'biceps'], equip: 'bw', bw: 1, inc: 2.5, note: 'Bras tendus en bas (étirement), menton au-dessus de la barre. Lestables.' },
    { name: 'Tirage vertical', muscles: ['back', 'biceps'], equip: 'gym', inc: 2.5, note: 'Bras tendus en haut, tire les coudes vers les hanches.' },
    { name: 'Tractions supination', muscles: ['back', 'biceps'], equip: 'bw', bw: 1, inc: 2.5, note: 'Paumes vers soi : plus de biceps.' },
  ],
  chest_iso: [
    { name: 'Écarté à la poulie', muscles: ['chest'], equip: 'gym', trend: true, inc: 2.5, note: 'Contrôle la phase d\'étirement, bras légèrement fléchis.', refs: ['wolf2023'] },
    { name: 'Écarté haltères', muscles: ['chest'], equip: 'db', inc: 2, note: 'Descends jusqu\'à un étirement marqué des pectoraux.' },
    { name: 'Pec deck', muscles: ['chest'], equip: 'gym', inc: 2.5, note: 'Amplitude complète.' },
  ],
  side_delt: [
    { name: 'Élévations latérales poulie', muscles: ['shoulders'], equip: 'gym', trend: true, inc: 1, hiRep: true, note: 'Poulie basse, câble derrière le corps : tension maintenue même bras le long du corps.', refs: ['wolf2023'] },
    { name: 'Élévations latérales haltères', muscles: ['shoulders'], equip: 'db', inc: 1, hiRep: true, note: 'Coudes légèrement fléchis, monte jusqu\'à l\'horizontale.' },
    { name: 'Élévations en Y (Y-raise)', muscles: ['shoulders'], equip: 'db', trend: true, inc: 1, hiRep: true, note: 'Buste penché sur banc incliné, bras en Y : deltoïde latéral et trapèze bas.' },
  ],
  rear_delt: [
    { name: 'Oiseau à la poulie', muscles: ['shoulders', 'back'], equip: 'gym', inc: 1, hiRep: true, note: 'Bras croisés devant, écarte vers l\'arrière.' },
    { name: 'Face pull', muscles: ['shoulders', 'back'], equip: 'gym', inc: 2.5, hiRep: true, note: 'Tire la corde vers le front, coudes hauts.' },
    { name: 'Oiseau haltères', muscles: ['shoulders', 'back'], equip: 'db', inc: 1, hiRep: true, note: 'Buste penché, écarte les bras.' },
  ],
  biceps: [
    { name: 'Curl incliné haltères', muscles: ['biceps'], equip: 'db', trend: true, inc: 1, note: 'Banc incliné, bras derrière le corps : biceps étiré en bas du mouvement.', refs: ['wolf2023'] },
    { name: 'Curl Bayesian à la poulie', muscles: ['biceps'], equip: 'gym', trend: true, inc: 1, note: 'Dos à la poulie, bras tiré vers l\'arrière : tension maximale en position étirée.', refs: ['wolf2023'] },
    { name: 'Curl barre EZ', muscles: ['biceps'], equip: 'gym', inc: 2.5, note: 'Coudes fixes, descente contrôlée.' },
    { name: 'Curl marteau', muscles: ['biceps'], equip: 'db', inc: 1, note: 'Prise neutre : biceps + brachial.' },
    { name: 'Tractions supination', muscles: ['back', 'biceps'], equip: 'bw', type: 'compound', bw: 1, inc: 2.5, note: 'Paumes vers soi : plus de biceps.' },
    { name: 'Rowing inversé supination', muscles: ['biceps', 'back'], equip: 'bw', type: 'compound', bw: 0.6, inc: 0, note: 'Paumes vers soi, coudes serrés : accent sur les biceps.' },
  ],
  triceps: [
    { name: 'Extension triceps au-dessus de la tête', muscles: ['triceps'], equip: 'db', trend: true, inc: 1, note: 'Bras au-dessus de la tête : le chef long est étiré, ~40 % d\'hypertrophie en plus que le pushdown dans l\'étude.', refs: ['maeo2023'] },
    { name: 'Barre au front', muscles: ['triceps'], equip: 'gym', inc: 2.5, note: 'Descends la barre derrière la tête pour étirer le triceps.' },
    { name: 'Extension triceps à la corde', muscles: ['triceps'], equip: 'gym', inc: 2.5, note: 'Coudes collés au corps, écarte la corde en bas.' },
    { name: 'Pompes diamant', muscles: ['triceps', 'chest'], equip: 'bw', bw: 0.65, inc: 0, note: 'Mains rapprochées, coudes le long du corps.' },
  ],
};

export const COMPOUND_SLOTS = new Set<Slot>(['squat', 'hinge', 'hpush', 'vpush', 'hpull', 'vpull']);
export const PRIORITY_SLOT: Record<MuscleId, Slot> = { chest: 'chest_iso', back: 'hpull', shoulders: 'side_delt', biceps: 'biceps', triceps: 'triceps', quads: 'quads_iso', hams: 'hams_iso', glutes: 'glute_iso', calves: 'calves', abs: 'abs' };

export const TEMPLATES: Record<string, { name: string; slots: Slot[] }> = {
  FB_A: { name: 'Full body A', slots: ['squat', 'hpush', 'vpull', 'hams_iso', 'side_delt', 'triceps'] },
  FB_B: { name: 'Full body B', slots: ['hinge', 'vpush', 'hpull', 'quads_iso', 'chest_iso', 'biceps'] },
  FB_C: { name: 'Full body C', slots: ['squat', 'hpush', 'hpull', 'hinge', 'side_delt', 'biceps', 'calves'] },
  U: { name: 'Haut', slots: ['hpush', 'vpull', 'vpush', 'hpull', 'side_delt', 'biceps', 'triceps'] },
  U2: { name: 'Haut', slots: ['vpush', 'hpull', 'hpush', 'vpull', 'chest_iso', 'rear_delt', 'triceps', 'biceps'] },
  L: { name: 'Bas', slots: ['squat', 'hinge', 'quads_iso', 'hams_iso', 'calves', 'abs'] },
  L2: { name: 'Bas', slots: ['hinge', 'squat', 'hams_iso', 'quads_iso', 'calves', 'abs'] },
  PUSH: { name: 'Push', slots: ['hpush', 'vpush', 'chest_iso', 'side_delt', 'triceps'] },
  PULL: { name: 'Pull', slots: ['vpull', 'hpull', 'rear_delt', 'biceps', 'biceps'] },
  LEGS: { name: 'Jambes', slots: ['squat', 'hinge', 'quads_iso', 'hams_iso', 'calves', 'abs'] },
};
export const SPLITS: Record<number, { name: string; days: [string, number][] }> = {
  2: { name: 'Full body', days: [['FB_A', 0], ['FB_B', 0]] },
  3: { name: 'Full body', days: [['FB_A', 0], ['FB_B', 0], ['FB_C', 1]] },
  4: { name: 'Haut / Bas', days: [['U', 0], ['L', 0], ['U2', 1], ['L2', 1]] },
  5: { name: 'Haut / Bas + Push / Pull / Jambes', days: [['U', 0], ['L', 0], ['PUSH', 1], ['PULL', 1], ['LEGS', 1]] },
  6: { name: 'Push / Pull / Jambes ×2', days: [['PUSH', 0], ['PULL', 0], ['LEGS', 0], ['PUSH', 1], ['PULL', 1], ['LEGS', 1]] },
};

export const VARIATIONS: Record<Variation, string> = {
  core: 'Mouvements principaux identiques, accessoires variés (recommandé)',
  same: 'Mêmes exercices à chaque séance (fréquence max)',
  varied: 'Exercices différents à chaque séance',
};

/**
 * Full body (2–3 j) : un "socle" de polyarticulaires répété à chaque séance
 * (fréquence par mouvement élevée), + une partie qui tourne.
 * Objectifs force : l'ordre du socle alterne → chaque mouvement principal a son jour lourd
 * (et des jours plus légers), à la manière d'une périodisation ondulante.
 */
export function fullBodyDays(nDays: number, variation: Variation, goal: Goal): { t: { name: string; slots: Slot[] }; v: number }[] {
  const core = ['squat', 'hpush', 'vpull'];
  if (variation === 'same') {
    const slots = [...core, 'hinge', 'hpull', 'side_delt', 'biceps', 'triceps'];
    return Array.from({ length: nDays }, () => ({ t: { name: 'Full body', slots }, v: 0 }));
  }
  const tails = nDays === 2
    ? [['hinge', 'hams_iso', 'side_delt', 'triceps'], ['hpull', 'vpush', 'quads_iso', 'biceps']]
    : [['hinge', 'side_delt', 'triceps'], ['hpull', 'hams_iso', 'biceps', 'chest_iso'], ['vpush', 'quads_iso', 'rear_delt', 'calves']];
  const strength = goal === 'strength' || goal === 'powerbuilding';
  return tails.map((tail, k) => {
    const c = strength && k % 2 === 1 ? ['hpush', 'squat', 'vpull'] : core;
    return { t: { name: 'Full body', slots: [...c, ...tail] }, v: k };
  });
}

export const GOALS: Record<Goal, { label: string; short: string }> = {
  hypertrophy: { label: 'Hypertrophie (muscle)', short: 'Hypertrophie' },
  strength: { label: 'Force', short: 'Force' },
  powerbuilding: { label: 'Force + muscle', short: 'Force + muscle' },
  general: { label: 'Forme générale', short: 'Forme' },
};
export const EQUIP: Record<Equipment, string> = { gym: 'Salle complète', db: 'Haltères + banc + barre de traction', bw: 'Poids du corps + barre de traction' };
export const LEVELS: Record<Level, string> = { beginner: 'Débutant (< 1 an)', intermediate: 'Intermédiaire (1–3 ans)', advanced: 'Avancé (3 ans +)' };

export function equipOk(exEquip: Equipment, userEquip: Equipment): boolean {
  if (userEquip === 'gym') return true;
  if (userEquip === 'db') return exEquip !== 'gym';
  return exEquip === 'bw';
}

/** Choisit un exercice pour un emplacement, en évitant les doublons dans la journée. */
export function pickExercise(slot: Slot, variant: number, p: Pick<GenParams, 'equipment' | 'level' | 'trend' | 'seed' | 'goal'>, usedToday: Set<string>, wantMain: boolean): ExDef | null {
  let cands = (EXDB[slot] || []).filter((e) => equipOk(e.equip, p.equipment) && (p.level !== 'beginner' || !e.lvl));
  if (!cands.length) cands = (EXDB[slot] || []).filter((e) => equipOk(e.equip, p.equipment));
  if (!cands.length) return null;
  const compound = COMPOUND_SLOTS.has(slot);
  // Polyarticulaires en salle : les grands classiques à la barre d'abord (socle stable, facile à suivre).
  // Les exercices "science-based" sont surtout privilégiés sur les accessoires.
  const score = (e: ExDef) => (wantMain && e.main ? -10 : 0)
    + (compound && e.main && p.equipment === 'gym' && (slot !== 'hinge' || p.goal === 'strength' || p.goal === 'powerbuilding') ? -3 : 0)
    + (p.trend && e.trend ? (compound ? -1 : -2) : 0);
  cands = cands.map((e, i) => ({ e, i })).sort((a, b) => score(a.e) - score(b.e) || a.i - b.i).map((x) => x.e);
  const free = cands.filter((e) => !usedToday.has(e.name));
  if (!free.length) return null; // pas de doublon dans une même séance
  // Le mouvement principal (force) reste le grand classique à la barre, quelle que soit la variante
  if (wantMain) { const main = free.find((e) => e.main); if (main) return main; }
  return free[(variant + (p.seed || 0)) % free.length];
}

export function scheme(goal: Goal | string, isMain: boolean, type: ExType, hiRep?: boolean): { repMin: number; repMax: number; rest: number; rir?: number } {
  if (hiRep) return { repMin: 12, repMax: 20, rest: 75 };
  if (type === 'isolation') {
    if (goal === 'strength') return { repMin: 8, repMax: 12, rest: 90 };
    if (goal === 'general') return { repMin: 12, repMax: 15, rest: 75, rir: 3 };
    return { repMin: 10, repMax: 15, rest: 90 };
  }
  if (goal === 'strength') return isMain ? { repMin: 3, repMax: 5, rest: 210 } : { repMin: 5, repMax: 8, rest: 180 };
  if (goal === 'powerbuilding') return isMain ? { repMin: 4, repMax: 6, rest: 180 } : { repMin: 6, repMax: 10, rest: 150 };
  if (goal === 'general') return { repMin: 8, repMax: 12, rest: 120, rir: 3 };
  return { repMin: 6, repMax: 10, rest: 150 };
}

/**
 * @param p { goal, days, duration, level, equipment, volume, priorities[], trend, seed }
 * @returns { program, notes[] }
 */
export const findDef = (name: string): ExDef | undefined => Object.values(EXDB).flat().find((e) => e.name === name);

/** Note listant les exercices "position étirée" présents dans le programme. */
export function trendNote(program: Pick<Program, 'days'>): Note | null {
  const used = new Map();
  for (const d of program.days) for (const e of d.exercises) {
    const def = findDef(e.name);
    if (def && def.trend) used.set(e.name, def.refs || []);
  }
  if (!used.size) return null;
  return { kind: 'trend', text: `Exercices choisis pour charger le muscle en position étirée, là où les études récentes montrent plus d'hypertrophie : ${[...used.keys()].join(', ')}.`,
    refs: [...new Set([...used.values()].flat())] };
}

/** Alternatives à un exercice : même mouvement d'abord, puis autres exercices du même muscle principal. */
export function alternativesFor(ex: Partial<Exercise> & { name: string }, p: { equipment: Equipment }, dayExercises: { name: string }[] = []): { def: ExDef; slot: Slot; sameMove: boolean }[] {
  const taken = new Set(dayExercises.map((e) => e.name));
  const prim = ex.muscles && ex.muscles[0];
  const out: { def: ExDef; slot: Slot; sameMove: boolean }[] = [];
  const seen = new Set<string>();
  const add = (def: ExDef, slot: Slot, sameMove: boolean) => {
    if (seen.has(def.name) || taken.has(def.name) || !equipOk(def.equip, p.equipment)) return;
    seen.add(def.name);
    out.push({ def, slot, sameMove });
  };
  const own = ex.slot;
  if (own && EXDB[own]) EXDB[own].forEach((d) => add(d, own, true));
  for (const [slot, list] of Object.entries(EXDB)) list.forEach((d) => { if (d.muscles[0] === prim) add(d, slot, slot === ex.slot); });
  return out;
}

/** Remplace un exercice généré par un autre (de la base ou saisi librement), en gardant séries et superset. */
export function swapExercise(ex: Exercise, p: { goal: Goal | string }, def: ExDef | null | undefined, slot: Slot): Exercise {
  const custom = !def;
  const name = custom ? slot : def.name;
  const inf = custom ? inferExercise(name) : null;
  const type = custom ? (inf?.type || ex.type) : (def.type || (COMPOUND_SLOTS.has(slot) ? 'compound' : 'isolation'));
  const hiRep = !custom && !!def.hiRep;
  const wasHi = ex.repMin >= 12;
  const keepScheme = type === ex.type && hiRep === wasHi;
  const sc = keepScheme ? { repMin: ex.repMin, repMax: ex.repMax, rest: ex.rest, rir: ex.rir } : scheme(p.goal, false, type, hiRep);
  const bwf = custom ? inferBodyweight(name) : (def.bw || 0);
  return { ...ex, id: uid(), name, type, repMin: sc.repMin, repMax: sc.repMax, rest: ex.superset || keepScheme ? ex.rest ?? sc.rest : sc.rest, rir: sc.rir ?? null,
    muscles: custom ? (inf?.muscles?.length ? inf.muscles : ex.muscles) : [...def.muscles],
    increment: custom ? (bwf ? 2.5 : (type === 'compound' ? 2.5 : 1)) : def.inc,
    note: custom ? '' : (def.note || ''), bw: bwf > 0, bwFactor: bwf || 1, slot: custom ? ex.slot : slot, autoMuscles: custom };
}

export function generateProgram(p: GenParams): { program: Program; notes: Note[] } {
  const split = SPLITS[Math.min(6, Math.max(2, p.days))];
  const T = VOLUME_TARGETS[p.volume] || VOLUME_TARGETS.optimal;
  const baseSets = p.volume === 'efficient' ? 2 : p.volume === 'high' ? 4 : 3;
  const settingsLike = { goal: p.goal === 'strength' ? 'strength' : 'hypertrophy', volumeTarget: p.volume };
  const letterCount: Record<string, number> = {};

  const variation = p.variation || 'core';
  let dayDefs = split.days.map(([tpl, v]) => ({ t: TEMPLATES[tpl], v }));
  if (p.days <= 3 && variation !== 'varied') dayDefs = fullBodyDays(p.days, variation, p.goal);
  const days = dayDefs.map(({ t, v: variant }) => {
    letterCount[t.name] = (letterCount[t.name] || 0) + 1;
    const used = new Set<string>();
    const slotSeen: Record<string, number> = {};
    const exercises: GenExercise[] = [];
    t.slots.forEach((slot, k) => {
      slotSeen[slot] = (slotSeen[slot] || 0) + 1;
      const wantMain = (p.goal === 'strength' || p.goal === 'powerbuilding') && k === 0 && COMPOUND_SLOTS.has(slot);
      // Socle identique d'une séance à l'autre : même variante pour les polyarticulaires (ou pour tout en mode "same")
      const base = variation === 'varied' ? variant : (variation === 'same' || COMPOUND_SLOTS.has(slot)) ? 0 : variant;
      const def = pickExercise(slot, base + slotSeen[slot] - 1, p, used, wantMain);
      if (!def) return;
      used.add(def.name);
      const type = def.type || (COMPOUND_SLOTS.has(slot) ? 'compound' : 'isolation');
      const isMain = wantMain && !!def.main;
      const sc = scheme(p.goal, isMain, type, def.hiRep);
      let sets = type === 'compound' ? baseSets : Math.max(2, baseSets - (p.volume === 'high' ? 1 : 0));
      if (isMain && p.goal !== 'hypertrophy') sets += 1;
      if (p.level === 'beginner') sets = Math.min(sets, 3);
      if ((p.priorities || []).includes(def.muscles[0])) sets += 1;
      exercises.push({
        id: uid(), name: def.name, sets: Math.min(5, sets), repMin: sc.repMin, repMax: sc.repMax,
        increment: def.inc, startWeight: 0, rest: sc.rest, rir: sc.rir ?? (isMain && p.goal === 'strength' ? 2 : null),
        note: def.note || '', muscles: [...def.muscles], type, autoMuscles: false, superset: false,
        bw: !!def.bw, bwFactor: def.bw || 1, trend: !!def.trend, refs: def.refs || [], slot,
      });
    });
    const n = letterCount[t.name];
    const sameName = dayDefs.filter((x) => x.t.name === t.name).length > 1;
    return { id: uid(), name: sameName ? `${t.name} ${String.fromCharCode(64 + n)}` : t.name, exercises };
  });

  // Priorités : un exercice en plus sur les séances qui ont le plus de marge de temps
  for (const m of p.priorities || []) {
    const slot = PRIORITY_SLOT[m];
    // Séances qui n'ont pas encore d'exercice de ce type, les plus courtes en durée d'abord (la moitié des séances, au moins une)
    const candidates = days.filter((d) => !d.exercises.some((e) => e.slot === slot)).sort((a, b) => estimateMinutes(a.exercises) - estimateMinutes(b.exercises));
    for (const d of candidates.slice(0, Math.max(1, Math.floor(days.length / 2)))) {
      // Pas plus qu'utile : on s'arrête quand le muscle atteint le haut de sa cible
      if (plannedVolume({ days }, p.days).vol[m] >= T.max) break;
      const def = pickExercise(slot, 1, p, new Set(d.exercises.map((e) => e.name)), false);
      if (!def) continue;
      const type = def.type || (COMPOUND_SLOTS.has(slot) ? 'compound' : 'isolation');
      const sc = scheme(p.goal, false, type, def.hiRep);
      d.exercises.push({ id: uid(), name: def.name, sets: baseSets, repMin: sc.repMin, repMax: sc.repMax, increment: def.inc, startWeight: 0,
        rest: sc.rest, rir: sc.rir ?? null, note: def.note || '', muscles: [...def.muscles], type, autoMuscles: false, superset: false,
        bw: !!def.bw, bwFactor: def.bw || 1, trend: !!def.trend, refs: def.refs || [], slot });
    }
  }

  // Équilibrage du volume vers la cible
  const program = { days };
  for (let it = 0; it < 300; it++) {
    const { vol } = plannedVolume(program, p.days);
    let changed = false;
    for (const m of MAJOR_MUSCLES) {
      const prio = (p.priorities || []).includes(m);
      const lo = T.min + (prio ? 2 : 0);
      const hi = T.max + (prio ? 2 : 0);
      const own = days.flatMap((d) => d.exercises).filter((e) => e.muscles[0] === m);
      if (!own.length) continue;
      if (vol[m] < lo) {
        const e = own.filter((x) => x.sets < 5).sort((a, b) => a.sets - b.sets)[0];
        if (e) { e.sets++; changed = true; }
      } else if (vol[m] > hi + 1) {
        const e = own.filter((x) => x.sets > 2).sort((a, b) => b.sets - a.sets)[0];
        if (e) { e.sets--; changed = true; }
      }
    }
    if (!changed) break;
  }

  // Supersets alternés sur les bras (et jambes si séance courte) pour gagner du temps
  for (const d of days) {
    const pairUp = (a: Slot, b: Slot, rest: number) => {
      const ia = d.exercises.findIndex((e) => e.slot === a);
      const ib = d.exercises.findIndex((e) => e.slot === b);
      if (ia < 0 || ib < 0) return;
      const [x] = d.exercises.splice(ib, 1);
      const ia2 = d.exercises.findIndex((e) => e.slot === a);
      d.exercises.splice(ia2 + 1, 0, x);
      d.exercises[ia2].superset = true;
      d.exercises[ia2].rest = rest;
      x.rest = rest;
    };
    pairUp('biceps', 'triceps', 60);
    if (p.duration <= 60) {
      pairUp('quads_iso', 'hams_iso', 60);
      pairUp('side_delt', 'rear_delt', 45);
      pairUp('chest_iso', 'side_delt', 60);
    }
    if (d.exercises.length) d.exercises[d.exercises.length - 1].superset = false;
  }

  // Durée : on retire des séries là où le muscle a le plus de marge au-dessus de sa cible
  // (muscles prioritaires en dernier), puis, si ça ne suffit pas, un exercice entier.
  const isPrio = (e: Partial<Exercise>) => !!e.muscles && (p.priorities || []).includes(e.muscles[0]);
  const floorOf = (e: Exercise) => (e.type === 'compound' ? 2 : 1);
  /** Marge d'un exercice : séries que son muscle principal peut perdre avant de passer sous sa cible. */
  // Un muscle prioritaire vise ~4 séries de plus que le minimum de la cible : au-delà, c'est lui qui cède du temps
  const prioFloor = Math.min(T.max, T.min + 4);
  const surplus = (e: Exercise, vol: Record<MuscleId, number>) => vol[e.muscles[0]] - (isPrio(e) ? prioFloor : T.min);
  /** Une étape de réduction, par ordre de gravité croissante. Renvoie false si rien n'est possible à ce niveau. */
  const trimStep = (d: Day, vol: Record<MuscleId, number>): boolean => {
    const reducible = (prio: boolean, aboveTarget: boolean) => d.exercises.filter((e) => isPrio(e) === prio && e.sets > floorOf(e) && (!aboveTarget || surplus(e, vol) > 0));
    const bySurplus = (list: Exercise[]) => list.reduce((a, b) => {
      const sa = surplus(a, vol) + (a.type === 'isolation' ? 0.5 : 0) + a.sets * 0.01;
      const sb = surplus(b, vol) + (b.type === 'isolation' ? 0.5 : 0) + b.sets * 0.01;
      return sb > sa ? b : a;
    });
    const removable = (prio: boolean) => d.exercises.map((e, i) => ({ e, i })).filter((x) => isPrio(x.e) === prio && (x.e.type === 'isolation' || x.i >= 3));
    const removeOne = (prio: boolean): boolean => {
      const list = removable(prio);
      if (!list.length || d.exercises.length <= 3) return false;
      const pick = list.reduce((a, b) => (surplus(b.e, vol) > surplus(a.e, vol) ? b : a));
      const [gone] = d.exercises.splice(pick.i, 1);
      // Délie le partenaire de superset de l'exercice retiré
      const prev = d.exercises[pick.i - 1];
      if (prev && prev.superset) { prev.superset = false; prev.rest = 90; }
      if (gone.superset && d.exercises[pick.i]) d.exercises[pick.i].rest = 90;
      if (d.exercises.length) d.exercises[d.exercises.length - 1].superset = false;
      return true;
    };
    const steps: (() => boolean)[] = [
      () => { const l = reducible(false, true); if (!l.length) return false; bySurplus(l).sets--; return true; }, // 1. autres muscles au-dessus de leur minimum
      () => { const l = reducible(true, true); if (!l.length) return false; bySurplus(l).sets--; return true; }, // 2. prioritaire au-dessus de son objectif
      () => { const l = reducible(false, false); if (!l.length) return false; bySurplus(l).sets--; return true; }, // 3. autres muscles jusqu'au plancher
      () => removeOne(false), // 4. retirer un accessoire d'un autre muscle
      () => { const l = reducible(true, false); if (!l.length) return false; bySurplus(l).sets--; return true; }, // 5. prioritaire jusqu'au plancher
      () => removeOne(true), // 6. dernier recours
    ];
    return steps.some((step) => step());
  };
  for (const d of days) {
    for (let guard = 0; guard < 80 && estimateMinutes(d.exercises) > p.duration; guard++) {
      if (!trimStep(d, plannedVolume({ days }, p.days).vol)) break;
    }
  }

  // Nettoyage des champs internes (on garde `slot` pour proposer des alternatives)
  for (const d of days) for (const e of d.exercises) { delete e.trend; delete e.refs; }

  const notes: Note[] = [];
  notes.push({ text: `${split.name} sur ${p.days} jours : chaque muscle est travaillé environ 2 fois par semaine, ce qui répartit le volume et garde des séries de qualité.`, refs: ['schoenfeld2016freq', 'pelland2024'] });
  const g = {
    hypertrophy: 'Polyarticulaires en 6–10 reps, isolation en 10–20 reps, à 1–2 reps de l\'échec : toutes ces fourchettes construisent du muscle si on s\'approche de l\'échec.',
    strength: 'Mouvement principal lourd (3–5 reps, 3–3:30 de repos), secondaires en 5–8 : les charges lourdes développent davantage la force maximale.',
    powerbuilding: 'Un mouvement lourd en début de séance (4–6 reps) pour la force, puis du travail en 6–15 reps pour le muscle.',
    general: 'Fourchettes modérées (8–15 reps) en gardant ~3 reps en réserve : progression régulière, peu de fatigue.',
  }[p.goal];
  notes.push({ text: g, refs: ['schoenfeld2017load', 'refalo2023'] });
  notes.push({ text: `Volume réglé sur ta cible ${T.label.toLowerCase()} (${T.range} séries dures / muscle / semaine)${(p.priorities || []).length ? `, avec un bonus pour tes priorités (${p.priorities.map((m) => MUSCLES[m]).join(', ')})` : ''}.`, refs: p.volume === 'efficient' ? ['iversen2021', 'pelland2024'] : ['schoenfeld2017vol', 'pelland2024'] });
  const tn = trendNote({ days });
  if (tn) notes.push(tn);
  if (variation === 'varied') {
    notes.push({ text: 'Variantes différentes d\'une séance à l\'autre pour un même mouvement : varier les exercices aide à développer toutes les régions du muscle. Revers : chaque exercice revient moins souvent, la progression sur un geste précis est plus lente.', refs: ['kassiano2022'] });
  } else if (variation === 'same') {
    notes.push({ text: 'Mêmes exercices à chaque séance : fréquence maximale sur chaque geste. La force est spécifique au mouvement, et l\'app recalibre tes charges à chaque séance. Revers : moins de variété pour développer toutes les régions des muscles.', refs: ['grgic2018', 'kassiano2022'] });
  } else {
    notes.push({ text: `Les mouvements principaux reviennent ${p.days <= 3 ? 'à chaque séance' : 'deux fois par semaine'} sous la même forme : c'est ce qui fait progresser sur un geste (la force est spécifique au mouvement), et l'app ajuste tes charges plus souvent. Les accessoires varient pour toucher les muscles sous d'autres angles.`, refs: ['grgic2018', 'kassiano2022'] });
    if (p.days <= 3 && (p.goal === 'strength' || p.goal === 'powerbuilding')) {
      notes.push({ text: 'Le mouvement en tête de séance alterne (squat un jour, développé couché le suivant) : chaque grand mouvement a un jour lourd (3–6 reps) et des jours plus légers (6–10 reps), à la manière d\'une périodisation ondulante. Chaque variante a sa propre progression.', refs: ['schoenfeld2017load'] });
    }
  }
  if (days.some((d) => d.exercises.some((e) => e.superset))) notes.push({ text: 'Supersets alternés (repos après chaque exercice) sur des muscles non concurrents : même volume, moins de temps.', refs: ['weakley2017'] });
  notes.push({ text: `Séances calibrées pour tenir en ~${p.duration} min.`, refs: [] });
  // Bilan honnête du volume obtenu : priorités et muscles restés sous la cible
  const finalVol = plannedVolume({ days }, p.days).vol;
  const r1 = (x: number) => (Math.round(x * 10) / 10).toLocaleString('fr-FR');
  if ((p.priorities || []).length) {
    notes.push({ level: 'good', refs: [], text: `Muscles prioritaires : ${p.priorities.map((m) => `${MUSCLES[m]} ${r1(finalVol[m])} séries/sem.`).join(' · ')} (cible ${T.range}).` });
  }
  const under = MAJOR_MUSCLES.filter((m) => !(p.priorities || []).includes(m) && finalVol[m] < T.min);
  if (under.length) {
    notes.push({ level: 'warn', refs: ['schoenfeld2017vol'], text: `Pour tenir en ${p.duration} min${(p.priorities || []).length ? ' avec tes priorités' : ''}, ces muscles restent sous ta cible (${T.range}) : ${under.map((m) => `${MUSCLES[m]} ${r1(finalVol[m])}`).join(' · ')}. Pour les remettre dans la cible : plus de temps par séance, une séance de plus${(p.priorities || []).length ? ', ou moins de priorités' : ''}.` });
  }

  const name = `${GOALS[p.goal].short} · ${split.name} ${p.days} j`;
  return {
    program: { id: uid(), name, days, meta: { generated: true, createdAt: Date.now(), ...p, priorities: [...(p.priorities || [])] } },
    notes,
  };
}
