/* ============================================================
   Évaluation du générateur : critères oui / non.
   Chaque critère vient d'une erreur déjà rencontrée ou d'une règle
   que l'app affiche à l'utilisateur. Un programme réussit un critère
   ou l'échoue ; le score d'un critère est son taux de réussite sur
   toute la grille de paramètres.
   ============================================================ */
import * as G from '../../src/engine/generator';
import { BACK_MUSCLES, MAJOR_MUSCLES, MUSCLES, backVolume, VOLUME_TARGETS, estimateMinutes, plannedVolume } from '../../src/engine/science';
import type { Exercise, GenParams, MuscleId, Program } from '../../src/engine/types';

export interface Ctx {
  p: GenParams;
  program: Program;
  notes: { text: string; level?: string }[];
  vol: Record<MuscleId, number>;
  freq: Record<MuscleId, number>;
  minutes: number[];
}

export interface Check {
  id: string;
  label: string;
  /** D'où vient ce critère. */
  why: string;
  /** Le critère s'applique-t-il à ces paramètres ? */
  applies?: (c: Ctx) => boolean;
  /** Liste des problèmes : vide = réussi. */
  run: (c: Ctx) => string[];
}

const r1 = (x: number) => Math.round(x * 10) / 10;
const prio = (c: Ctx, m: MuscleId) => (c.p.priorities || []).includes(m);
const allEx = (c: Ctx) => c.program.days.flatMap((d) => d.exercises);
const HEAVY_BARBELL = ['Squat barre', 'Soulevé de terre'];
/** Mouvements de force de référence attendus en objectif force (salle complète). */
const STRENGTH_LIFTS = ['Squat barre', 'Développé couché', 'Soulevé de terre'];

export const CHECKS: Check[] = [
  {
    id: 'seances',
    label: 'Bon nombre de séances, au moins 3 exercices chacune',
    why: 'Base : le programme doit correspondre aux jours choisis.',
    run: (c) => [
      ...(c.program.days.length !== c.p.days ? [`${c.program.days.length} séances au lieu de ${c.p.days}`] : []),
      ...c.program.days.filter((d) => d.exercises.length < 3).map((d) => `${d.name} : ${d.exercises.length} exercices`),
    ],
  },
  {
    id: 'duree',
    label: 'Chaque séance tient dans la durée choisie',
    why: 'Promesse affichée : « séances calibrées pour tenir en ~N min ».',
    run: (c) => c.program.days.flatMap((d, i) => (c.minutes[i] > c.p.duration + 3 ? [`${d.name} : ${c.minutes[i]} min`] : [])),
  },
  {
    id: 'doublons',
    label: 'Aucun exercice en double dans une séance',
    why: 'Erreur déjà vue lors de la rotation des accessoires.',
    run: (c) => c.program.days.flatMap((d) => {
      const n = d.exercises.map((e) => e.name);
      return new Set(n).size === n.length ? [] : [`${d.name} : ${n.filter((x, i) => n.indexOf(x) !== i).join(', ')}`];
    }),
  },
  {
    id: 'materiel',
    label: 'Uniquement du matériel disponible',
    why: 'Un exercice impossible à faire casse la séance.',
    run: (c) => allEx(c).flatMap((e) => {
      const def = G.findDef(e.name);
      return def && !G.equipOk(def.equip, c.p.equipment) ? [`${e.name} (${def.equip})`] : [];
    }),
  },
  {
    id: 'couverture',
    label: 'Aucun grand muscle délaissé, quadriceps et ischios travaillés en direct',
    why: 'Erreur déjà vue : jambes oubliées. Les bras et les fessiers peuvent être travaillés indirectement (tirages, développés, squats). Un muscle sous la moitié du bas de la cible est un défaut quand un autre muscle (non prioritaire) reçoit sa dose complète : le temps aurait pu être mieux partagé. Si aucun muscle n\'atteint la cible, c\'est le temps qui manque (et l\'utilisateur est prévenu).',
    run: (c) => {
      const T = VOLUME_TARGETS[c.p.volume];
      const full = MAJOR_MUSCLES.filter((m) => !prio(c, m) && c.vol[m] >= T.min - 0.01);
      return [
        ...(['quads', 'hams'] as MuscleId[]).filter((m) => !allEx(c).some((e) => e.muscles[0] === m)).map((m) => `${MUSCLES[m]} sans exercice direct`),
        ...(full.length ? MAJOR_MUSCLES.filter((m) => c.vol[m] < T.min / 2 - 0.01).map((m) => `${MUSCLES[m]} ${r1(c.vol[m])} < ${T.min / 2} alors que ${MUSCLES[full[0]]} a ${r1(c.vol[full[0]])}`) : []),
      ];
    },
  },
  {
    id: 'volume-temps',
    label: 'Pas de muscle sous la cible s\'il reste du temps',
    why: 'Un muscle sous la cible n\'est acceptable que si les séances sont déjà pleines.',
    run: (c) => {
      const T = VOLUME_TARGETS[c.p.volume];
      const under = MAJOR_MUSCLES.filter((m) => c.vol[m] < T.min - 0.01);
      if (!under.length) return [];
      const spare = c.minutes.map((x) => c.p.duration - x);
      const roomy = spare.filter((s) => s >= 8).length;
      return roomy ? [`${under.map((m) => `${MUSCLES[m]} ${r1(c.vol[m])}`).join(', ')} sous ${T.min} alors que ${roomy} séance(s) ont ≥ 8 min de marge`] : [];
    },
  },
  {
    id: 'volume-annonce',
    label: 'Tout muscle sous la cible est signalé à l\'utilisateur',
    why: 'Transparence : la note « ces muscles restent sous ta cible » doit être complète.',
    run: (c) => {
      const T = VOLUME_TARGETS[c.p.volume];
      const warn = c.notes.filter((n) => n.level === 'warn').map((n) => n.text).join(' ');
      return MAJOR_MUSCLES.filter((m) => !prio(c, m) && c.vol[m] < T.min - 0.01 && !warn.includes(MUSCLES[m])).map((m) => `${MUSCLES[m]} ${r1(c.vol[m])} non signalé`);
    },
  },
  {
    id: 'volume-exces',
    label: 'Aucun muscle très au-delà de la cible',
    why: 'Au-delà du haut de la cible, les gains sont marginaux et la fatigue monte (rendements décroissants).',
    run: (c) => {
      const T = VOLUME_TARGETS[c.p.volume];
      return MAJOR_MUSCLES.filter((m) => !prio(c, m) && c.vol[m] > T.max + 2).map((m) => `${MUSCLES[m]} ${r1(c.vol[m])} > ${T.max}`);
    },
  },
  {
    id: 'priorites',
    label: 'Les muscles prioritaires reçoivent nettement plus',
    why: 'Promesse du réglage « muscles prioritaires » : viser le bas de la cible + 4 séries (plafonné au haut). Si le temps manque, un prioritaire doit au moins recevoir autant que le mieux servi des autres muscles.',
    applies: (c) => (c.p.priorities || []).length > 0,
    run: (c) => {
      const T = VOLUME_TARGETS[c.p.volume];
      const lo = Math.min(T.max, T.min + 4) - 0.5;
      const roomy = c.minutes.some((x) => c.p.duration - x >= 8);
      const bestOther = Math.max(...MAJOR_MUSCLES.filter((m) => !prio(c, m)).map((m) => c.vol[m]));
      return c.p.priorities.filter((m) => c.vol[m] < lo && (roomy || c.vol[m] < bestOther - 0.01))
        .map((m) => `${MUSCLES[m]} ${r1(c.vol[m])} < ${lo}${roomy ? ' (il reste du temps)' : ` (un autre muscle a ${r1(bestOther)})`}`);
    },
  },
  {
    id: 'frequence',
    label: 'Chaque grand muscle travaillé au moins 2 fois par semaine',
    why: 'Fréquence de 2×/semaine affichée comme repère (Schoenfeld 2016, Pelland 2026). Une séance compte si le muscle y reçoit au moins 2 séries effectives (le travail indirect compte pour moitié). Applicable dès 3 séances.',
    applies: (c) => c.p.days >= 3,
    run: (c) => MAJOR_MUSCLES.map((m) => [m, c.program.days.filter((d) => G.sessionSets(d.exercises, m) >= 2 - 0.01).length] as const)
      .filter(([, n]) => n < 2).map(([m, n]) => `${MUSCLES[m]} ${n}×`),
  },
  {
    id: 'cap-seance',
    label: `Au plus ${G.SESSION_SET_CAP} séries par muscle et par séance`,
    why: 'Au-delà, les séries supplémentaires de la séance rapportent peu (Remmert 2025).',
    run: (c) => c.program.days.flatMap((d) => MAJOR_MUSCLES.filter((m) => G.sessionSets(d.exercises, m) > G.SESSION_SET_CAP + 0.01).map((m) => `${d.name} : ${MUSCLES[m]} ${r1(G.sessionSets(d.exercises, m))}`)),
  },
  {
    id: 'equilibre',
    label: 'Tirage au moins égal à 80 % de la poussée',
    why: 'Équilibre poussée / tirage pour les épaules : le dos ne doit pas être loin derrière les pectoraux (sauf si seuls les pectoraux sont prioritaires).',
    applies: (c) => !(prio(c, 'chest') && !BACK_MUSCLES.some((m) => prio(c, m))),
    run: (c) => (backVolume(c.vol) < 0.8 * c.vol.chest - 0.01 ? [`Tirage ${r1(backVolume(c.vol))} pour Pectoraux ${r1(c.vol.chest)}`] : []),
  },
  {
    id: 'redondance',
    label: 'Pas deux exercices d\'isolation pour un même muscle quand un seul suffit',
    why: 'Erreur déjà vue : 2 séries d\'élévations latérales à la poulie et 2 aux haltères dans la même séance. Un seul exercice porte jusqu\'à 5 séries : au-delà, une seconde variante a du sens (ex. deux curls de 3 séries un jour de tirage) ; en dessous, c\'est du temps d\'installation perdu.',
    run: (c) => c.program.days.flatMap((d) => {
      const seen = new Map<string, Exercise>();
      const out: string[] = [];
      for (const e of d.exercises) {
        if (e.type !== 'isolation' || !e.muscles[0]) continue;
        const prev = seen.get(e.muscles[0]);
        if (prev && prev.sets + e.sets <= 5) out.push(`${d.name} : ${prev.name} ${prev.sets}× et ${e.name} ${e.sets}×`);
        if (!prev) seen.set(e.muscles[0], e);
      }
      return out;
    }),
  },
  {
    id: 'socle',
    label: 'Full body (muscle ou forme) : les 3 mouvements principaux reviennent à chaque séance',
    why: 'Promesse des modes « socle » et « identique » : les mêmes mouvements principaux ouvrent chaque séance, pour progresser sur un geste (la force est spécifique au mouvement). Erreur déjà vue : un superset ajouté s\'intercalait dans le socle.',
    applies: (c) => c.p.days <= 3 && c.p.variation !== 'varied' && (c.p.goal === 'hypertrophy' || c.p.goal === 'general'),
    run: (c) => {
      const heads = c.program.days.map((d) => d.exercises.slice(0, 3).map((e) => e.name).sort().join(', '));
      return new Set(heads).size === 1 ? [] : c.program.days.map((d, i) => `${d.name} : ${heads[i]}`);
    },
  },
  {
    id: 'supersets',
    label: 'Supersets entre muscles non concurrents',
    why: 'Note affichée : « supersets alternés sur des muscles non concurrents ».',
    run: (c) => c.program.days.flatMap((d) => d.exercises.flatMap((e, i) => {
      const n = d.exercises[i + 1];
      if (!e.superset || !n) return [];
      const shared = e.muscles.slice(0, 1).filter((m) => n.muscles.slice(0, 1).includes(m));
      return shared.length ? [`${d.name} : ${e.name} + ${n.name} (${MUSCLES[shared[0]]})`] : [];
    })),
  },
  {
    id: 'repos-lourds',
    label: 'Aucun exercice lourd (≤ 6 reps) en superset',
    why: 'Un superset réduit le repos entre deux séries d\'un même exercice à ~160 s : trop peu pour les charges lourdes (3 min et plus).',
    run: (c) => c.program.days.flatMap((d) => d.exercises.flatMap((e, i) => {
      const inPair = e.superset || !!d.exercises[i - 1]?.superset;
      return inPair && e.repMax <= 6 ? [`${d.name} : ${e.name} ${e.repMin}–${e.repMax}`] : [];
    })),
  },
  {
    id: 'objectif-force',
    label: 'Objectif force en salle : squat, développé couché et soulevé de terre, en reps basses',
    why: 'Spécificité : la force se construit sur le mouvement testé, avec des charges lourdes (≤ 6 reps).',
    applies: (c) => c.p.goal === 'strength' && c.p.equipment === 'gym',
    run: (c) => {
      const ex = allEx(c);
      return STRENGTH_LIFTS.flatMap((n) => {
        const found = ex.filter((e) => e.name === n);
        if (!found.length) return [`${n} absent`];
        return found.some((e) => e.repMax <= 6) ? [] : [`${n} jamais en ≤ 6 reps`];
      });
    },
  },
  {
    id: 'objectif-muscle',
    label: 'Objectif muscle ou forme en salle : pas de barre lourde imposée',
    why: 'Erreur déjà vue : squat barre et soulevé de terre en hypertrophie, alors que des machines stables font aussi bien avec moins de fatigue.',
    applies: (c) => (c.p.goal === 'hypertrophy' || c.p.goal === 'general') && c.p.equipment === 'gym',
    run: (c) => allEx(c).filter((e) => HEAVY_BARBELL.includes(e.name)).map((e) => e.name),
  },
  {
    id: 'debutant',
    label: 'Débutant : aucun exercice marqué « intermédiaire ou plus »',
    why: 'Les exercices techniques sont réservés aux pratiquants expérimentés.',
    applies: (c) => c.p.level === 'beginner',
    run: (c) => allEx(c).filter((e) => G.findDef(e.name)?.lvl).map((e) => e.name),
  },
  {
    id: 'consignes',
    label: 'Chaque exercice a une consigne d\'exécution',
    why: 'Erreur déjà vue : descriptions absentes, trop longues ou qui argumentent au lieu d\'expliquer.',
    run: (c) => allEx(c).filter((e) => {
      const n = e.note || '';
      return n.length < 20 || n.length > 170 || /étude|hypertrophie|grossi|le seul|plus efficace/i.test(n);
    }).map((e) => `${e.name} : « ${(e.note || '').slice(0, 40)}… »`),
  },
];

export function context(p: GenParams): Ctx {
  const { program, notes } = G.generateProgram(p);
  const { vol, freq } = plannedVolume(program, p.days);
  return { p, program, notes, vol, freq, minutes: program.days.map((d) => estimateMinutes(d.exercises)) };
}

/** La grille : toutes les combinaisons de réglages proposées dans l'app. */
export function grid(): GenParams[] {
  const out: GenParams[] = [];
  const PRIOS: MuscleId[][] = [[], ['biceps'], ['glutes', 'chest'], ['quads', 'hams', 'lats']];
  for (const goal of Object.keys(G.GOALS) as GenParams['goal'][])
    for (const days of [2, 3, 4, 5, 6])
      for (const duration of [45, 60, 75, 90])
        for (const level of ['beginner', 'intermediate', 'advanced'] as const)
          for (const equipment of ['gym', 'db', 'bw'] as const)
            for (const volume of ['efficient', 'optimal', 'high'] as const)
              for (const variation of ['core', 'same', 'varied'] as const)
                for (const priorities of PRIOS)
                  out.push({ goal, days, duration, level, equipment, volume, variation, priorities, trend: true, seed: 0 });
  return out;
}
