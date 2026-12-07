import { MUSCLES, MAJOR_MUSCLES, BACK_MUSCLES, backVolume, VOLUME_TARGETS, SET_SECONDS, estimateMinutes, fitToTime, plannedVolume, inferExercise, inferBodyweight } from './science';
import { uid, isNum } from './util';
import { LEGACY_NOTES } from './legacyNotes';
import type { Exercise, Program, GenParams, Note, MuscleId, Goal, Equipment, ExType, Variation, Level, Day } from './types';

/**
 * Stabilité d'un exercice :
 * 1 = libre (équilibre et gainage limitent la charge : squat barre, développé debout, tractions…)
 * 2 = appuyé (banc, appui poitrine, haltères assis)
 * 3 = guidé (machine, poulie, Smith)
 */
export type Stability = 1 | 2 | 3;

/** Exercice de la base du générateur. */
export interface ExDef {
  name: string;
  muscles: MuscleId[];
  equip: Equipment;
  type?: ExType;
  /** Mouvement de force de référence (barre), mis en avant en objectif force. */
  main?: boolean;
  /** Charge le muscle en position étirée. */
  trend?: boolean;
  lvl?: number;
  inc: number;
  bw?: number;
  hiRep?: boolean;
  /** Stabilité (3 par défaut pour l'isolation). */
  stab?: Stability;
  /** Forte charge sur la colonne et fatigue générale élevée. */
  axial?: boolean;
  note?: string;
  refs?: string[];
}
type Slot = string;
type GenExercise = Exercise & { trend?: boolean; refs?: string[] };

/* ============================================================
   Générateur de programmes "science-based". Fonctions pures.

   Principes :
   - chaque muscle travaillé ≥ 2×/semaine (Schoenfeld 2016/2019, Pelland 2024) ;
   - choix des polyarticulaires selon l'objectif. Hypertrophie : machines, poulies et
     exercices appuyés d'abord. Ils font jeu égal avec les poids libres pour le muscle
     (Haugen 2023), avec moins de fatigue et de technique. Force : les mouvements à la
     barre, car la force est spécifique à l'outil (Haugen 2023) ;
   - couverture régionale : leg extension pour le droit fémoral, que le squat développe peu
     (Zabaleta-Korta 2021). Flexion de genou et charnière de hanche pour les ischios, que le
     squat ne développe pas (Kubo 2019, Maeo 2021). Mollets debout (Kinoshita 2023) ;
   - fourchettes de reps selon l'objectif (Schoenfeld 2017, Currier 2023) ;
   - volume ajusté à la cible, plafonné à ~11 séries par muscle et par séance (Remmert 2025) ;
   - variantes différentes d'une séance à l'autre pour les accessoires (Kassiano 2022) ;
   - supersets sur l'isolation pour gagner du temps (Weakley 2017).
   ============================================================ */

// equip : 'gym' = salle complète, 'db' = haltères + banc (+ barre de traction), 'bw' = poids du corps (+ barre de traction)
// lvl : 0 = accessible débutant, 1 = plutôt intermédiaire/avancé
// Ordre dans chaque liste = ordre de préférence en hypertrophie, à pénalités égales.
export const EXDB: Record<Slot, ExDef[]> = {
  squat: [
    { name: 'Hack squat', muscles: ['quads', 'glutes'], equip: 'gym', stab: 3, inc: 5, note: 'Pieds au milieu de la plateforme. Descends le plus bas possible, genoux vers l\'avant, puis pousse sans verrouiller.' },
    { name: 'Presse à cuisses', muscles: ['quads', 'glutes'], equip: 'gym', stab: 3, inc: 5, note: 'Pieds au milieu du plateau, largeur d\'épaules. Descends le plus bas possible sans décoller le bassin du dossier.' },
    { name: 'Squat à la Smith', muscles: ['quads', 'glutes'], equip: 'gym', stab: 3, inc: 2.5, note: 'Pieds un peu devant la barre. Descends au moins à la parallèle, buste gainé.' },
    { name: 'Squat bulgare', muscles: ['quads', 'glutes'], equip: 'db', stab: 1, trend: true, inc: 2, note: 'Pied arrière posé sur un banc, haltères en main. Descends jusqu\'à ce que le genou arrière frôle le sol.', refs: ['wolf2023'] },
    { name: 'Goblet squat', muscles: ['quads', 'glutes'], equip: 'db', stab: 2, inc: 2, note: 'Haltère tenu contre la poitrine. Descends le plus bas possible en gardant le buste droit.' },
    { name: 'Squat barre', muscles: ['quads', 'glutes'], equip: 'gym', stab: 1, axial: true, main: true, inc: 2.5, note: 'Barre sur les trapèzes, buste gainé. Descends au moins à la parallèle, plus bas si ta mobilité le permet.', refs: ['kubo2019'] },
    { name: 'Squat bulgare (poids du corps)', muscles: ['quads', 'glutes'], equip: 'bw', stab: 1, inc: 0, note: 'Pied arrière posé sur un banc. Descends en 3 s jusqu\'à ce que le genou arrière frôle le sol. Ajoute un sac lesté pour progresser.' },
  ],
  hinge: [
    { name: 'Soulevé de terre roumain', muscles: ['hams', 'glutes'], equip: 'gym', stab: 2, inc: 2.5, note: 'Genoux à peine fléchis, dos neutre. Pousse les hanches en arrière jusqu\'à sentir l\'étirement des ischios, barre près des jambes.' },
    { name: 'Soulevé de terre roumain haltères', muscles: ['hams', 'glutes'], equip: 'db', stab: 2, inc: 2, note: 'Genoux à peine fléchis, dos neutre. Pousse les hanches en arrière jusqu\'à sentir l\'étirement des ischios.' },
    { name: 'Extension de hanche à 45°', muscles: ['hams', 'glutes'], equip: 'gym', stab: 3, inc: 2.5, note: 'Bassin juste au bord du coussin. Descends en pliant les hanches, puis remonte en serrant les fessiers. Tiens un disque pour progresser.' },
    { name: 'Hip thrust', muscles: ['glutes', 'hams'], equip: 'gym', stab: 2, inc: 2.5, note: 'Haut du dos sur un banc, barre sur les hanches (avec une mousse). Monte jusqu\'à l\'alignement épaules-hanches-genoux, pause 1 s, menton rentré.', refs: ['plotkin2023'] },
    { name: 'Hip thrust haltère', muscles: ['glutes', 'hams'], equip: 'db', stab: 2, inc: 2, note: 'Haut du dos sur un banc, haltère sur les hanches. Monte jusqu\'à l\'alignement épaules-hanches-genoux, pause 1 s.' },
    { name: 'Soulevé de terre', muscles: ['glutes', 'hams', 'upperback'], equip: 'gym', stab: 1, axial: true, main: true, inc: 2.5, note: 'Barre au-dessus du milieu du pied, dos neutre. Pousse le sol avec les jambes en gardant la barre collée aux jambes.' },
    { name: 'Soulevé de terre roumain unijambe', muscles: ['hams', 'glutes'], equip: 'bw', stab: 1, inc: 0, note: 'Une jambe tendue vers l\'arrière, dos neutre. Penche-toi jusqu\'à l\'étirement des ischios de la jambe d\'appui. Tiens une charge pour progresser.' },
  ],
  // Emplacement dédié aux fessiers (utilisé quand ils sont prioritaires)
  glute_iso: [
    { name: 'Hip thrust', muscles: ['glutes', 'hams'], equip: 'gym', type: 'compound', stab: 2, inc: 2.5, note: 'Haut du dos sur un banc, barre sur les hanches (avec une mousse). Monte jusqu\'à l\'alignement épaules-hanches-genoux, pause 1 s, menton rentré.', refs: ['plotkin2023'] },
    { name: 'Abduction de hanche à la machine', muscles: ['glutes'], equip: 'gym', inc: 2.5, hiRep: true, note: 'Buste penché vers l\'avant, mains sur la machine. Écarte les genoux le plus loin possible, retour contrôlé.' },
    { name: 'Hip thrust haltère', muscles: ['glutes', 'hams'], equip: 'db', type: 'compound', stab: 2, inc: 2, note: 'Haut du dos sur un banc, haltère sur les hanches. Monte jusqu\'à l\'alignement épaules-hanches-genoux, pause 1 s.' },
    { name: 'Pont fessier unijambe', muscles: ['glutes', 'hams'], equip: 'bw', inc: 0, note: 'Allongé sur le dos, un pied au sol. Pousse dans le talon pour monter le bassin, pause 2 s en haut.' },
  ],
  hams_iso: [
    { name: 'Leg curl assis', muscles: ['hams'], equip: 'gym', trend: true, inc: 2.5, note: 'Cuisses bien bloquées sous le boudin. Plie les genoux au maximum, puis remonte lentement jusqu\'à la jambe tendue.', refs: ['maeo2021'] },
    { name: 'Leg curl allongé', muscles: ['hams'], equip: 'gym', inc: 2.5, note: 'Bassin plaqué au banc. Ramène les talons vers les fesses, retour lent jusqu\'à la jambe tendue.' },
    { name: 'Leg curl glissé', muscles: ['hams'], equip: 'bw', inc: 0, note: 'Allongé sur le dos, talons sur une serviette ou des patins, bassin levé. Ramène les talons vers les fesses, puis repousse lentement.' },
    { name: 'Nordic curl (ischios)', muscles: ['hams'], equip: 'bw', lvl: 1, inc: 0, note: 'Genoux sur un tapis, chevilles bloquées. Descends le buste le plus lentement possible, rattrape-toi avec les mains.' },
  ],
  quads_iso: [
    { name: 'Leg extension', muscles: ['quads'], equip: 'gym', trend: true, inc: 2.5, note: 'Dossier incliné vers l\'arrière, genoux alignés avec l\'axe de la machine. Monte jusqu\'à la jambe tendue. En fin de série, ajoute des demi-répétitions côté genou plié.', refs: ['zabaleta2021', 'pedrosa2022', 'partials2025'] },
    { name: 'Fentes arrière haltères', muscles: ['quads', 'glutes'], equip: 'db', type: 'compound', stab: 1, inc: 2, note: 'Haltères en main. Grand pas en arrière, descends jusqu\'à ce que le genou arrière frôle le sol.' },
    { name: 'Sissy squat', muscles: ['quads'], equip: 'bw', lvl: 1, inc: 0, note: 'Tiens un support, monte sur la pointe des pieds. Pousse les genoux vers l\'avant et penche le buste en arrière, puis remonte.' },
    { name: 'Fentes arrière', muscles: ['quads', 'glutes'], equip: 'bw', type: 'compound', stab: 1, inc: 0, note: 'Grand pas en arrière, descends en 3 s jusqu\'à ce que le genou arrière frôle le sol.' },
  ],
  calves: [
    { name: 'Mollets debout à la machine', muscles: ['calves'], equip: 'gym', trend: true, inc: 5, hiRep: true, note: 'Genoux tendus, avant des pieds au bord de la marche. Descends talons au plus bas (pause 2 s), puis monte sur la pointe.', refs: ['kinoshita2023', 'kassiano2023'] },
    { name: 'Mollets à la presse', muscles: ['calves'], equip: 'gym', trend: true, inc: 5, hiRep: true, note: 'Genoux tendus, avant des pieds au bas du plateau. Laisse les talons descendre au maximum, puis pousse sur la pointe.', refs: ['kinoshita2023', 'kassiano2023'] },
    { name: 'Mollets debout', muscles: ['calves'], equip: 'bw', trend: true, inc: 2.5, hiRep: true, note: 'Sur une marche, une jambe à la fois, genou tendu. Talon au plus bas (pause 2 s), puis monte sur la pointe. Haltère en main pour progresser.', refs: ['kinoshita2023', 'kassiano2023'] },
  ],
  abs: [
    { name: 'Crunch à la poulie', muscles: ['abs'], equip: 'gym', inc: 2.5, hiRep: true, note: 'À genoux face à la poulie, corde derrière la tête. Enroule la colonne vers le bassin, hanches fixes.' },
    { name: 'Relevé de jambes suspendu', muscles: ['abs'], equip: 'bw', inc: 0, hiRep: true, note: 'Suspendu à la barre. Monte les jambes en enroulant le bassin, sans balancer.' },
    { name: 'Roulette abdominale', muscles: ['abs'], equip: 'bw', lvl: 1, inc: 0, note: 'À genoux, bassin rentré. Avance la roue aussi loin que possible sans creuser le dos, puis reviens.' },
  ],
  hpush: [
    { name: 'Chest press machine', muscles: ['chest', 'triceps', 'frontdelts'], equip: 'gym', stab: 3, inc: 5, note: 'Siège réglé pour avoir les poignées au milieu de la poitrine. Laisse les mains revenir loin vers l\'arrière, puis pousse.' },
    { name: 'Développé incliné haltères', muscles: ['chest', 'frontdelts', 'triceps'], equip: 'db', stab: 2, inc: 2, note: 'Banc à ~30°, omoplates serrées. Descends les haltères jusqu\'à l\'étirement des pectoraux, puis pousse.' },
    { name: 'Développé couché', muscles: ['chest', 'triceps', 'frontdelts'], equip: 'gym', stab: 2, main: true, inc: 2.5, note: 'Omoplates serrées, pieds au sol. Descends la barre jusqu\'à toucher le bas des pectoraux, puis pousse.' },
    { name: 'Développé couché haltères', muscles: ['chest', 'triceps', 'frontdelts'], equip: 'db', stab: 2, inc: 2, note: 'Omoplates serrées. Descends les haltères un peu sous la ligne de la poitrine, puis pousse.' },
    { name: 'Pompes déficit', muscles: ['chest', 'triceps', 'frontdelts'], equip: 'bw', stab: 2, trend: true, bw: 0.65, inc: 0, note: 'Mains sur des poignées ou des haltères, corps gainé. Descends la poitrine plus bas que les mains, puis pousse.', refs: ['wolf2023', 'ebben2011'] },
    { name: 'Dips', muscles: ['chest', 'triceps', 'frontdelts'], equip: 'bw', stab: 1, lvl: 1, bw: 1, inc: 2.5, note: 'Buste penché vers l\'avant. Descends jusqu\'à l\'étirement des pectoraux, puis pousse. Ajoute une ceinture lestée pour progresser.' },
  ],
  vpush: [
    { name: 'Développé épaules machine', muscles: ['frontdelts', 'triceps', 'sidedelts'], equip: 'gym', stab: 3, inc: 2.5, note: 'Siège réglé pour avoir les poignées à hauteur d\'oreilles. Dos contre le dossier, pousse vers le haut.' },
    { name: 'Développé épaules haltères', muscles: ['frontdelts', 'triceps', 'sidedelts'], equip: 'db', stab: 2, inc: 2, note: 'Assis, dossier presque vertical. Descends les haltères à hauteur d\'oreilles, puis pousse.' },
    { name: 'Développé militaire', muscles: ['frontdelts', 'triceps', 'sidedelts'], equip: 'gym', stab: 1, axial: true, main: true, inc: 2.5, note: 'Debout, fessiers et abdos serrés. Pousse la barre au-dessus de la tête, tête qui passe sous la barre.' },
    { name: 'Pompes piquées (pike)', muscles: ['frontdelts', 'triceps', 'sidedelts'], equip: 'bw', stab: 2, inc: 0, note: 'Hanches hautes, corps en V. Descends la tête vers le sol entre les mains, puis pousse. Surélève les pieds pour progresser.' },
  ],
  hpull: [
    { name: 'Rowing machine appui poitrine', muscles: ['upperback', 'lats', 'reardelts', 'biceps'], equip: 'gym', stab: 3, inc: 5, note: 'Poitrine contre l\'appui. Laisse les épaules partir vers l\'avant, puis tire les coudes vers l\'arrière.' },
    { name: 'Tirage horizontal poulie', muscles: ['upperback', 'lats', 'reardelts', 'biceps'], equip: 'gym', stab: 3, inc: 2.5, note: 'Assis, dos droit. Laisse les épaules partir vers l\'avant, puis tire la poignée vers le ventre en serrant les omoplates.' },
    { name: 'Rowing poitrine appuyée', muscles: ['upperback', 'lats', 'reardelts', 'biceps'], equip: 'db', stab: 2, inc: 2, note: 'Buste à plat ventre sur un banc incliné. Laisse les bras pendre, puis tire les coudes vers l\'arrière.' },
    { name: 'Rowing haltère unilatéral', muscles: ['lats', 'upperback', 'biceps'], equip: 'db', stab: 2, inc: 2, note: 'Main et genou sur le banc. Laisse le bras pendre, puis tire le coude vers la hanche.' },
    { name: 'Rowing barre', muscles: ['upperback', 'lats', 'reardelts', 'biceps'], equip: 'gym', stab: 1, axial: true, main: true, inc: 2.5, note: 'Buste penché à ~45°, dos neutre. Tire la barre vers le nombril.' },
    { name: 'Rowing inversé', muscles: ['upperback', 'lats', 'reardelts', 'biceps'], equip: 'bw', stab: 2, bw: 0.6, inc: 0, note: 'Sous une barre, corps gainé. Tire la poitrine vers la barre. Surélève les pieds pour progresser.' },
    { name: 'Rowing inversé prise large', muscles: ['upperback', 'reardelts', 'lats'], equip: 'bw', stab: 2, bw: 0.6, inc: 0, note: 'Sous une barre, mains écartées, coudes à 90°. Tire la poitrine vers la barre.' },
  ],
  vpull: [
    { name: 'Tirage vertical', muscles: ['lats', 'biceps', 'upperback'], equip: 'gym', stab: 3, inc: 2.5, note: 'Cuisses bloquées. Laisse les bras se tendre en haut, puis tire les coudes vers les hanches.' },
    { name: 'Tractions', muscles: ['lats', 'biceps', 'upperback'], equip: 'bw', stab: 1, main: true, bw: 1, inc: 2.5, note: 'Pars bras tendus, monte le menton au-dessus de la barre. Moins de 5 répétitions ? Utilise un élastique ou fais des descentes lentes. Ajoute du lest pour progresser.' },
    { name: 'Tirage vertical prise neutre', muscles: ['lats', 'biceps', 'upperback'], equip: 'gym', stab: 3, inc: 2.5, note: 'Poignée en V, buste légèrement incliné. Laisse les bras se tendre en haut, puis tire vers le haut de la poitrine.' },
    { name: 'Tractions supination', muscles: ['lats', 'biceps', 'upperback'], equip: 'bw', stab: 1, bw: 1, inc: 2.5, note: 'Paumes vers toi. Pars bras tendus, monte le menton au-dessus de la barre.' },
  ],
  chest_iso: [
    { name: 'Écarté à la poulie', muscles: ['chest'], equip: 'gym', trend: true, inc: 2.5, note: 'Bras légèrement fléchis, figés. Ouvre jusqu\'à l\'étirement des pectoraux, puis ramène les mains devant toi.', refs: ['wolf2023'] },
    { name: 'Pec deck', muscles: ['chest'], equip: 'gym', inc: 2.5, note: 'Siège réglé pour avoir les poignées à hauteur de poitrine. Ouvre jusqu\'à l\'étirement, puis ramène.' },
    { name: 'Écarté haltères', muscles: ['chest'], equip: 'db', inc: 2, note: 'Allongé sur un banc, bras légèrement fléchis. Ouvre jusqu\'à l\'étirement des pectoraux, puis ramène.' },
  ],
  side_delt: [
    { name: 'Élévations latérales poulie', muscles: ['sidedelts'], equip: 'gym', trend: true, inc: 1, hiRep: true, note: 'Poulie basse, câble qui passe derrière toi. Monte le bras sur le côté jusqu\'à l\'horizontale.', refs: ['wolf2023'] },
    { name: 'Élévations latérales machine', muscles: ['sidedelts'], equip: 'gym', inc: 2.5, hiRep: true, note: 'Coudes contre les coussins. Monte jusqu\'à l\'horizontale, retour contrôlé.' },
    { name: 'Élévations latérales haltères', muscles: ['sidedelts'], equip: 'db', inc: 1, hiRep: true, note: 'Coudes légèrement fléchis. Monte les bras sur les côtés jusqu\'à l\'horizontale, sans élan.' },
    { name: 'Élévations en Y (Y-raise)', muscles: ['sidedelts'], equip: 'db', inc: 1, hiRep: true, note: 'À plat ventre sur un banc incliné. Monte les bras en Y, pouces vers le haut.' },
    { name: 'Pompes piquées pieds surélevés', muscles: ['sidedelts', 'frontdelts', 'triceps'], equip: 'bw', type: 'compound', stab: 2, bw: 0.7, inc: 0, note: 'Pieds sur un banc, hanches au-dessus des épaules. Descends la tête vers le sol entre les mains, puis pousse.' },
  ],
  rear_delt: [
    { name: 'Oiseau à la machine', muscles: ['reardelts', 'upperback'], equip: 'gym', inc: 2.5, hiRep: true, note: 'Face à la machine (pec deck réglé en arrière), bras presque tendus. Écarte vers l\'arrière.' },
    { name: 'Oiseau à la poulie', muscles: ['reardelts', 'upperback'], equip: 'gym', inc: 1, hiRep: true, note: 'Câbles croisés devant toi, bras presque tendus. Écarte vers l\'arrière.' },
    { name: 'Face pull', muscles: ['reardelts', 'upperback'], equip: 'gym', inc: 2.5, hiRep: true, note: 'Corde à hauteur de visage. Tire vers le front en écartant les mains, coudes hauts.' },
    { name: 'Oiseau haltères', muscles: ['reardelts', 'upperback'], equip: 'db', inc: 1, hiRep: true, note: 'À plat ventre sur un banc incliné, bras presque tendus. Écarte vers l\'arrière.' },
    { name: 'Face pull au poids du corps', muscles: ['reardelts', 'upperback'], equip: 'bw', bw: 0.5, inc: 0, hiRep: true, note: 'Sous une barre haute, corps gainé et incliné. Tire la barre vers le front en écartant les coudes.' },
  ],
  biceps: [
    { name: 'Curl Bayesian à la poulie', muscles: ['biceps'], equip: 'gym', trend: true, inc: 1, note: 'Dos à la poulie, un pas en avant, bras qui part derrière le corps. Plie le coude sans le bouger.', refs: ['wolf2023'] },
    { name: 'Curl incliné haltères', muscles: ['biceps'], equip: 'db', trend: true, inc: 1, note: 'Assis sur un banc incliné à ~45°, bras pendants derrière le corps. Plie les coudes sans les avancer.', refs: ['wolf2023'] },
    { name: 'Curl pupitre', muscles: ['biceps'], equip: 'gym', inc: 2.5, note: 'Bras posés sur le pupitre. Descends jusqu\'au bras presque tendu, en contrôlant.' },
    { name: 'Curl barre EZ', muscles: ['biceps'], equip: 'gym', inc: 2.5, note: 'Coudes fixes le long du corps. Monte sans élan, descente contrôlée.' },
    { name: 'Curl marteau', muscles: ['biceps'], equip: 'db', inc: 1, note: 'Paumes face à face, coudes fixes. Monte sans élan.' },
    { name: 'Curl au poids du corps', muscles: ['biceps'], equip: 'bw', bw: 0.5, inc: 0, note: 'Sous une barre, paumes vers le haut, corps gainé. Plie les coudes pour amener le front vers la barre, coudes fixes.' },
    { name: 'Tractions supination prise serrée', muscles: ['biceps', 'lats'], equip: 'bw', type: 'compound', stab: 1, bw: 1, inc: 2.5, note: 'Paumes vers toi, mains à largeur d\'épaules. Pars bras tendus, monte le menton au-dessus de la barre.' },
    { name: 'Rowing inversé supination', muscles: ['biceps', 'lats', 'upperback'], equip: 'bw', type: 'compound', stab: 2, bw: 0.6, inc: 0, note: 'Sous une barre, paumes vers toi, coudes serrés. Tire la poitrine vers la barre.' },
  ],
  triceps: [
    { name: 'Extension triceps poulie au-dessus de la tête', muscles: ['triceps'], equip: 'gym', trend: true, inc: 2.5, note: 'Dos à la poulie, corde derrière la tête, coudes vers l\'avant. Tends les bras au-dessus de la tête.', refs: ['maeo2023'] },
    { name: 'Extension triceps au-dessus de la tête', muscles: ['triceps'], equip: 'db', trend: true, inc: 1, note: 'Assis, un haltère tenu à deux mains derrière la tête. Tends les bras vers le haut, coudes serrés.', refs: ['maeo2023'] },
    { name: 'Extension triceps à la corde', muscles: ['triceps'], equip: 'gym', inc: 2.5, note: 'Coudes collés au corps. Pousse la corde vers le bas en écartant les mains.' },
    { name: 'Barre au front', muscles: ['triceps'], equip: 'gym', inc: 2.5, note: 'Allongé sur un banc. Descends la barre derrière le front, coudes fixes, puis tends les bras.' },
    { name: 'Pompes diamant', muscles: ['triceps', 'chest'], equip: 'bw', bw: 0.65, inc: 0, note: 'Mains rapprochées sous la poitrine, coudes le long du corps. Descends la poitrine vers les mains.' },
  ],
};

const isStrengthGoal = (g: Goal | string) => g === 'strength' || g === 'powerbuilding';
/** Au-delà de ~11 séries (fractionnelles) par muscle et par séance, les gains plafonnent (Remmert 2025, prépublication). */
export const SESSION_SET_CAP = 11;
/** Séries d'une séance pour un muscle : directes ×1, secondaires ×½ (méthode fractionnelle). */
export const sessionSets = (exs: Pick<Exercise, 'sets' | 'muscles'>[], m: MuscleId): number =>
  exs.reduce((a, e) => { const i = (e.muscles || []).indexOf(m); return a + (i < 0 ? 0 : (e.sets || 0) * (i === 0 ? 1 : 0.5)); }, 0);

export const COMPOUND_SLOTS = new Set<Slot>(['squat', 'hinge', 'hpush', 'vpush', 'hpull', 'vpull']);
export const PRIORITY_SLOT: Record<MuscleId, Slot> = { chest: 'chest_iso', lats: 'vpull', upperback: 'hpull', frontdelts: 'vpush', sidedelts: 'side_delt', reardelts: 'rear_delt', biceps: 'biceps', triceps: 'triceps', quads: 'quads_iso', hams: 'hams_iso', glutes: 'glute_iso', calves: 'calves', abs: 'abs' };
/** Emplacement de repli quand le matériel n'offre rien pour l'emplacement habituel (ex. pas d'isolation pectoraux au poids du corps). */
const FALLBACK_SLOT: Partial<Record<MuscleId, Slot>> = { chest: 'hpush', lats: 'vpull', upperback: 'hpull', sidedelts: 'vpush', reardelts: 'hpull', quads: 'squat', hams: 'hinge' };
/** Emplacement à utiliser pour ajouter un exercice direct d'un muscle avec ce matériel. */
export function slotFor(m: MuscleId, equipment: Equipment): Slot {
  const s = PRIORITY_SLOT[m];
  if ((EXDB[s] || []).some((e) => equipOk(e.equip, equipment))) return s;
  return FALLBACK_SLOT[m] ?? s;
}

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
  LEGS: { name: 'Jambes', slots: ['hinge', 'squat', 'hams_iso', 'quads_iso', 'calves', 'abs'] },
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
    if (!isStrengthGoal(goal)) return Array.from({ length: nDays }, () => ({ t: { name: 'Full body', slots }, v: 0 }));
    // Force : mêmes mouvements, mais celui qui ouvre la séance (donc travaillé lourd) tourne :
    // squat, développé couché, puis soulevé de terre en objectif force.
    const leads = goal === 'strength' ? ['squat', 'hpush', 'hinge'] : ['squat', 'hpush'];
    return Array.from({ length: nDays }, (_, k) => {
      const lead = leads[k % leads.length];
      // Force sur 2 séances : le 2e jour enchaîne développé couché et soulevé de terre lourds ; les quadriceps passent par un exercice d'isolation
      if (goal === 'strength' && nDays === 2 && k === 1) return { t: { name: 'Full body', slots: ['hpush', 'hinge', ...slots.filter((x) => !['hpush', 'hinge', 'squat'].includes(x)), 'quads_iso'] }, v: 0 };
      return { t: { name: 'Full body', slots: [lead, ...slots.filter((x) => x !== lead)] }, v: 0 };
    });
  }
  const tails = nDays === 2
    ? [['hinge', 'hams_iso', 'side_delt', 'triceps'], ['hpull', 'vpush', 'quads_iso', 'biceps']]
    : [['hinge', 'side_delt', 'triceps'], ['hpull', 'hams_iso', 'biceps', 'chest_iso'], ['vpush', 'quads_iso', 'rear_delt', 'calves']];
  const strength = isStrengthGoal(goal);
  return tails.map((tail, k) => {
    let c = strength && k % 2 === 1 ? ['hpush', 'squat', 'vpull'] : core;
    let t = tail;
    // Force, 2 séances : le 2e jour associe développé couché et soulevé de terre lourds (le squat est lourd le 1er jour).
    if (goal === 'strength' && nDays === 2 && k === 1) { c = ['hpush', 'hinge', 'vpull']; t = tail.filter((x) => x !== 'hinge'); }
    // Force, 3 séances : le 3e jour commence par le soulevé de terre (1×/semaine, le plus fatigant),
    // le squat reste 2×/semaine et le développé couché 3×.
    if (goal === 'strength' && nDays === 3 && k === 2) { c = ['hinge', 'hpush', 'vpull']; t = tail.filter((x) => x !== 'hinge'); }
    return { t: { name: 'Full body', slots: [...c, ...t] }, v: k };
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

export const stabOf = (e: ExDef, slot?: Slot): Stability => e.stab ?? (e.type === 'compound' || (slot && COMPOUND_SLOTS.has(slot)) ? 2 : 3);

/**
 * Score d'un exercice pour un emplacement (plus bas = préféré).
 * - Force : les mouvements de référence à la barre, car la force est spécifique à l'outil
 *   (Haugen 2023). Le soulevé de terre classique seulement en tête de séance, ou s'il n'y a
 *   pas déjà un squat barre ce jour-là (fatigue).
 * - Force + muscle : barre sur le mouvement de tête, le squat et le développé couché ; le
 *   reste comme en hypertrophie.
 * - Hypertrophie / forme : à hypertrophie égale entre machines et poids libres (Haugen 2023),
 *   on préfère ce qui est stable et peu fatigant pour le dos. On s'approche ainsi de l'échec
 *   en sécurité, avec une technique simple et une progression de charge régulière.
 *   Débutant : encore plus de guidé.
 */
export function exerciseScore(e: ExDef, slot: Slot, p: Pick<GenParams, 'goal' | 'level' | 'trend' | 'equipment'>, usedToday: Set<string>, wantMain: boolean): number {
  const compound = COMPOUND_SLOTS.has(slot);
  let s = 0;
  if (wantMain && e.main) s -= 10;
  if (compound && e.main && p.equipment === 'gym') {
    if (p.goal === 'strength' && (slot !== 'hinge' || wantMain || !usedToday.has('Squat barre'))) s -= 3;
    else if (p.goal === 'powerbuilding' && (slot === 'squat' || slot === 'hpush')) s -= 3;
  }
  if (!isStrengthGoal(p.goal) || (!wantMain && !(e.main && s < 0))) {
    const st = stabOf(e, slot);
    if (compound || e.type === 'compound') {
      if (st === 1) s += 1;
      if (e.axial) s += 2;
      if (p.level === 'beginner' && st === 3) s -= 1;
    }
  }
  if (p.trend && e.trend) s -= compound ? 1 : 2;
  return s;
}

/** Choisit un exercice pour un emplacement, en évitant les doublons dans la journée. */
export function pickExercise(slot: Slot, variant: number, p: Pick<GenParams, 'equipment' | 'level' | 'trend' | 'seed' | 'goal'>, usedToday: Set<string>, wantMain: boolean): ExDef | null {
  let cands = (EXDB[slot] || []).filter((e) => equipOk(e.equip, p.equipment) && (p.level !== 'beginner' || !e.lvl));
  if (!cands.length) cands = (EXDB[slot] || []).filter((e) => equipOk(e.equip, p.equipment));
  if (!cands.length) return null;
  // Matériel complet : on préfère les exercices faits pour ce matériel (une machine plutôt que sa version maison)
  // Avec une salle, les exercices au poids du corps se chargent mal (sauf s'ils sont lestables, comme les tractions)
  const equipRank = (e: ExDef) => (e.equip === p.equipment ? 0 : e.equip === 'db' ? 0.5 : (e.bw || 0) >= 1 ? 0.5 : p.equipment === 'gym' ? 1.5 : 1);
  const score = (e: ExDef) => exerciseScore(e, slot, p, usedToday, wantMain) + equipRank(e);
  cands = cands.map((e, i) => ({ e, i, sc: score(e) })).sort((a, b) => a.sc - b.sc || a.i - b.i).map((x) => x.e);
  const free = cands.filter((e) => !usedToday.has(e.name));
  if (!free.length) return null; // pas de doublon dans une même séance
  // Le mouvement principal (force) reste le grand classique à la barre, quelle que soit la variante
  if (wantMain) { const main = free.find((e) => e.main); if (main) return main; }
  return free[(variant + (p.seed || 0)) % free.length];
}

export function scheme(goal: Goal | string, isMain: boolean, type: ExType, hiRep?: boolean, stab?: Stability): { repMin: number; repMax: number; rest: number; rir?: number } {
  if (hiRep) return { repMin: 12, repMax: 20, rest: 75 };
  if (type === 'isolation') {
    if (goal === 'strength') return { repMin: 8, repMax: 12, rest: 90 };
    if (goal === 'general') return { repMin: 12, repMax: 15, rest: 75, rir: 3 };
    return { repMin: 10, repMax: 15, rest: 90 };
  }
  if (goal === 'strength') return isMain ? { repMin: 3, repMax: 5, rest: 210 } : { repMin: 5, repMax: 8, rest: 180 };
  if (goal === 'powerbuilding') return isMain ? { repMin: 4, repMax: 6, rest: 180 } : { repMin: 6, repMax: 10, rest: 150 };
  if (goal === 'general') return { repMin: 8, repMax: 12, rest: 120, rir: 3 };
  // Hypertrophie : 8–12 sur les machines (charge fine, peu de stress articulaire), 6–10 sur les poids libres
  return stab === 3 ? { repMin: 8, repMax: 12, rest: 150 } : { repMin: 6, repMax: 10, rest: 150 };
}

/**
 * @param p { goal, days, duration, level, equipment, volume, priorities[], trend, seed }
 * @returns { program, notes[] }
 */
export const findDef = (name: string): ExDef | undefined => Object.values(EXDB).flat().find((e) => e.name === name);

/** Description à jour d'un exercice : une ancienne description du générateur est remplacée, une note personnelle est gardée. */
export function currentNote(name: string, note: string): string {
  if (!note || !LEGACY_NOTES.has(note)) return note;
  return findDef(name)?.note ?? note;
}

/** Note listant les exercices "position étirée" présents dans le programme. */
export function trendNote(program: Pick<Program, 'days'>): Note | null {
  const used = new Map();
  for (const d of program.days) for (const e of d.exercises) {
    const def = findDef(e.name);
    if (def && def.trend) used.set(e.name, def.refs || []);
  }
  if (!used.size) return null;
  return { kind: 'trend', text: `Exercices qui chargent le muscle en position étirée, au moins aussi efficaces que les autres (avantage léger dans certaines études) : ${[...used.keys()].join(', ')}.`,
    refs: [...new Set([...[...used.values()].flat(), 'lml2025'])] };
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
  const sc = keepScheme ? { repMin: ex.repMin, repMax: ex.repMax, rest: ex.rest, rir: ex.rir } : scheme(p.goal, false, type, hiRep, def ? stabOf(def, slot) : undefined);
  const bwf = custom ? inferBodyweight(name) : (def.bw || 0);
  return { ...ex, id: uid(), name, type, repMin: sc.repMin, repMax: sc.repMax, rest: ex.superset || keepScheme ? ex.rest ?? sc.rest : sc.rest, rir: sc.rir ?? null,
    muscles: custom ? (inf?.muscles?.length ? inf.muscles : ex.muscles) : [...def.muscles],
    increment: custom ? (bwf ? 2.5 : (type === 'compound' ? 2.5 : 1)) : def.inc,
    note: custom ? '' : (def.note || ''), bw: bwf > 0, bwFactor: bwf || 1, slot: custom ? ex.slot : slot, autoMuscles: custom };
}

/**
 * Réparation finale d'un programme généré, sans jamais dépasser la durée ni le plafond par séance :
 * 1. un muscle très au-delà du haut de sa cible perd des séries (ou un exercice) là où il est le plus chargé ;
 * 2. un muscle sous sa cible gagne des séries, ou un exercice direct, dans les séances qui ont du temps libre ;
 * 3. dès 3 séances, un grand muscle travaillé une seule fois par semaine (au moins 2 séries effectives par séance)
 *    gagne une deuxième séance, quitte à prendre une série à un muscle qui a de la marge.
 */
/** Deux exercices d'isolation pour un même muscle dans une séance, à 5 séries au plus à eux deux :
 *  le second rejoint le premier (même volume, une installation de moins). */
function mergeIsolation(days: Day[]): void {
  const paired = (d: Day, i: number) => !!d.exercises[i].superset || !!d.exercises[i - 1]?.superset;
  for (const d of days) {
    for (let i = 0; i < d.exercises.length; i++) {
      const e = d.exercises[i];
      if (e.type !== 'isolation' || !e.muscles[0]) continue;
      const k = d.exercises.findIndex((x, j) => j < i && x.type === 'isolation' && x.muscles[0] === e.muscles[0]);
      if (k < 0 || d.exercises[k].sets + e.sets > 5) continue;
      // On retire celui qui n'est pas en superset (sinon le partenaire perdrait son repos prévu)
      const [keep, drop] = !paired(d, i) ? [k, i] : !paired(d, k) ? [i, k] : [-1, -1];
      if (keep < 0) continue;
      const K = d.exercises[keep], D = d.exercises[drop];
      K.sets += D.sets;
      for (const m of D.muscles.slice(1)) if (!K.muscles.includes(m)) K.muscles.push(m);
      d.exercises.splice(drop, 1);
      i = Math.min(i, drop) - 1;
    }
  }
}

function repair(days: Day[], p: GenParams, T: { min: number; max: number }, addTo: (d: Day, slot: Slot) => boolean): void {
  const prios = p.priorities || [];
  const vol = () => plannedVolume({ days }, p.days).vol;
  const chestOnly = prios.includes('chest') && !prios.some((m) => BACK_MUSCLES.includes(m));
  const baseLo = (m: MuscleId) => (prios.includes(m) ? Math.min(T.max, T.min + 4) : T.min);
  // Le dos vise aussi au moins 80 % du volume des pectoraux (équilibre poussée / tirage)
  const lo = baseLo;
  const margin = (d: Day) => p.duration - estimateMinutes(d.exercises);
  const capOk = (d: Day) => (Object.keys(MUSCLES) as MuscleId[]).every((m) => sessionSets(d.exercises, m) <= SESSION_SET_CAP + 1e-9);
  const hits = (d: Day, m: MuscleId) => sessionSets(d.exercises, m) >= 2 - 1e-9;
  const hitDays = (m: MuscleId) => days.filter((d) => hits(d, m)).length;
  const needFreq = days.length >= 3;
  // Full body à socle commun : les 3 mouvements principaux en tête de séance ne sont jamais retirés
  const coreN = p.days <= 3 && (p.variation || 'core') !== 'varied' ? 3 : 1;
  /** Équilibre poussée / tirage (sauf si seuls les pectoraux sont prioritaires). */
  const balanced = () => { const v = vol(); return chestOnly || backVolume(v) >= 0.8 * v.chest - 1e-9; };
  /** Applique une modification ; l'annule si la séance dépasse la durée ou le plafond. */
  const attempt = (d: Day, apply: () => (() => void) | null): boolean => {
    const bal = balanced();
    const undo = apply();
    if (!undo) return false;
    if (margin(d) >= 0 && capOk(d) && (!bal || balanced())) return true;
    undo();
    return false;
  };
  const addSet = (d: Day, e: Exercise) => e.sets < 5 && attempt(d, () => { e.sets++; return () => { e.sets--; }; });
  /** Ajoute un exercice direct du muscle ; s'il ne rentre pas, le met en superset avec un accessoire d'un autre muscle (repos après le tour). */
  const addExercise = (d: Day, m: MuscleId, sets: number): boolean => {
    // Déjà un exercice d'isolation pour ce muscle : on lui ajoute des séries plutôt qu'un doublon,
    // tant qu'il en porte 5 au plus (deux élévations latérales à 2 séries n'apportent rien de plus)
    const iso = d.exercises.find((e) => e.type === 'isolation' && e.muscles[0] === m);
    if (iso && iso.sets + sets <= 5) {
      return attempt(d, () => { iso.sets += sets; return () => { iso.sets -= sets; }; });
    }
    return addExerciseNew(d, m, sets);
  };
  const addExerciseNew = (d: Day, m: MuscleId, sets: number) => attempt(d, () => {
    const n = d.exercises.length;
    if (!addTo(d, slotFor(m, p.equipment)) || d.exercises.length === n) return null;
    const e = d.exercises[n];
    if (e.muscles[0] !== m) { d.exercises.splice(n, 1); return null; }
    e.sets = sets;
    return () => { d.exercises.splice(n, 1); };
  }) || attempt(d, () => {
    const n = d.exercises.length;
    if (!addTo(d, slotFor(m, p.equipment)) || d.exercises.length === n) return null;
    const e = d.exercises[n];
    d.exercises.splice(n, 1);
    // En superset, le repos entre deux séries d'un même exercice devient ~60 + 40 + 60 = 160 s : on n'y met
    // que des exercices dont le repos prévu ne dépasse pas ça (jamais les mouvements lourds de force)
    const SS_REST = 60;
    const maxRest = 2 * SS_REST + SET_SECONDS;
    if (e.muscles[0] !== m || (e.rest ?? 90) > maxRest) return null;
    e.sets = sets;
    // Le superset se place après le bloc de mouvements principaux, pour ne jamais s'intercaler dans le socle commun
    const lead = d.exercises.findIndex((x) => !x.slot || !COMPOUND_SLOTS.has(x.slot as Slot));
    const from = Math.max(1, (lead < 0 ? d.exercises.length : lead) - 1);
    const j = d.exercises.findIndex((x, i) => i >= from && (x.rest ?? 90) <= maxRest && !x.superset && !d.exercises[i - 1]?.superset
      && !x.muscles.some((mm) => e.muscles.includes(mm)));
    if (j < 0) return null;
    const partner = d.exercises[j];
    const rest = partner.rest;
    d.exercises.splice(j + 1, 0, e);
    partner.superset = true; partner.rest = SS_REST; e.rest = SS_REST;
    return () => { d.exercises.splice(j + 1, 1); partner.superset = false; partner.rest = rest; };
  });
  /** Ne casse rien d'acquis : aucun grand muscle ne repasse sous sa cible ni sous 2 séances par semaine. */
  const keeps = (before: Record<MuscleId, number>, hitBefore: Record<string, number>, floor: (m: MuscleId) => number = lo) => {
    const after = vol();
    return balanced() && MAJOR_MUSCLES.every((m) => (after[m] >= floor(m) - 1e-9 || after[m] >= before[m] - 1e-9) && (!needFreq || hitDays(m) >= Math.min(2, hitBefore[m])));
  };
  const snapshotHits = () => Object.fromEntries(MAJOR_MUSCLES.map((m) => [m, hitDays(m)]));
  /** Libère une série dans la séance, sur un muscle qui a de la marge. Renvoie de quoi l'annuler. */
  const freeOneSet = (d: Day, keep: MuscleId, floor: (m: MuscleId) => number = lo): (() => void) | null => {
    const v = vol();
    const hb = snapshotHits();
    const cands = d.exercises.filter((e) => e.sets > 2 && e.muscles[0] !== keep && !prios.includes(e.muscles[0]) && v[e.muscles[0]] - 1 >= floor(e.muscles[0]))
      .sort((a, b) => (v[b.muscles[0]] - lo(b.muscles[0])) - (v[a.muscles[0]] - lo(a.muscles[0])));
    for (const e of cands) {
      e.sets--;
      if (keeps(v, hb, floor)) return () => { e.sets++; };
      e.sets++;
    }
    return null;
  };

  /** Libère la place d'un exercice entier (jamais celui qui ouvre la séance), pris à un muscle qui a de la marge. */
  const freeOneExercise = (d: Day, keep: MuscleId, floor: (m: MuscleId) => number = lo): (() => void) | null => {
    const v = vol();
    const hb = snapshotHits();
    const cands = d.exercises.map((e, i) => ({ e, i })).filter((x) => (x.i >= coreN || x.e.type === 'isolation') && d.exercises.length > 3 && x.e.muscles[0] !== keep && !prios.includes(x.e.muscles[0]))
      .sort((a, b) => (v[b.e.muscles[0]] - lo(b.e.muscles[0])) - (v[a.e.muscles[0]] - lo(a.e.muscles[0])));
    for (const { e, i } of cands) {
      d.exercises.splice(i, 1);
      const prev = d.exercises[i - 1];
      const paired = !!prev?.superset;
      if (paired) prev.superset = false;
      if (keeps(v, hb, floor)) return () => { if (paired) prev.superset = true; d.exercises.splice(i, 0, e); };
      if (paired) prev.superset = true;
      d.exercises.splice(i, 0, e);
    }
    return null;
  };
  /** Essaie `fn` ; si la séance manque de temps, libère jusqu'à 4 séries ou un exercice pris à des muscles qui ont de la marge. */
  const withRoom = (d: Day, keep: MuscleId, fn: () => boolean, floor: (m: MuscleId) => number = lo): boolean => {
    if (fn()) return true;
    const undos: (() => void)[] = [];
    for (let k = 0; k < 4; k++) {
      const u = freeOneSet(d, keep, floor) || freeOneExercise(d, keep, floor);
      if (!u) break;
      undos.push(u);
      if (fn()) return true;
    }
    undos.reverse().forEach((u) => u());
    return false;
  };

  for (let guard = 0; guard < 400; guard++) {
    let changed = false;

    // 1. Excès
    for (const m of MAJOR_MUSCLES) {
      const v = vol();
      if (prios.includes(m) || v[m] <= T.max + 2) continue;
      const own = days.flatMap((d) => d.exercises.filter((e) => e.muscles[0] === m && e.sets > 2).map((e) => ({ d, e })))
        .sort((a, b) => sessionSets(b.d.exercises, m) - sessionSets(a.d.exercises, m) || b.e.sets - a.e.sets);
      const hb = snapshotHits();
      let done = false;
      for (const { e } of own) {
        e.sets--;
        if (keeps(v, hb)) { done = true; break; }
        e.sets++;
      }
      if (!done) {
        // Retirer un exercice de ce muscle (jamais un des mouvements principaux en tête de séance), là où il est le plus chargé
        const rm = days.flatMap((d) => d.exercises.map((e, i) => ({ d, e, i })))
          .filter((x) => x.e.muscles[0] === m && x.d.exercises.length > 3 && (x.i >= coreN || x.e.type === 'isolation'))
          .sort((a, b) => sessionSets(b.d.exercises, m) - sessionSets(a.d.exercises, m));
        for (const x of rm) {
          const [gone] = x.d.exercises.splice(x.i, 1);
          const prev = x.d.exercises[x.i - 1];
          const wasPaired = !!prev?.superset;
          if (prev && wasPaired) prev.superset = false;
          if (keeps(v, hb)) { done = true; break; }
          if (prev && wasPaired) prev.superset = true;
          x.d.exercises.splice(x.i, 0, gone);
        }
      }
      if (done) changed = true;
    }

    // Quadriceps et ischios toujours travaillés en direct (les polyarticulaires ne suffisent pas aux ischios)
    for (const m of ['quads', 'hams'] as MuscleId[]) {
      if (days.some((d) => d.exercises.some((e) => e.muscles[0] === m))) continue;
      const recv = vol()[m];
      const order = [...days].sort((a, b) => sessionSets(b.exercises, m) - sessionSets(a.exercises, m) || margin(b) - margin(a));
      if (order.some((d) => withRoom(d, m, () => addExercise(d, m, 2)) || withRoom(d, m, () => addExercise(d, m, 2), (x) => Math.min(lo(x), recv)))) changed = true;
    }

    // 2. Sous la cible, avec du temps libre
    for (const m of MAJOR_MUSCLES) {
      if (vol()[m] >= lo(m) - 1e-9) continue;
      const own = days.flatMap((d) => d.exercises.filter((e) => e.muscles[0] === m).map((e) => ({ d, e })))
        .sort((a, b) => margin(b.d) - margin(a.d) || a.e.sets - b.e.sets);
      if (own.some(({ d, e }) => addSet(d, e))) { changed = true; continue; }
      const room = [...days].sort((a, b) => Number(a.exercises.some((e) => e.muscles[0] === m)) - Number(b.exercises.some((e) => e.muscles[0] === m)) || margin(b) - margin(a));
      if (room.some((d) => addExercise(d, m, 2))) { changed = true; continue; }
      // Plus de temps libre : on prend à un muscle qui a de la marge
      const tryDay = (d: Day) => () => d.exercises.some((e) => e.muscles[0] === m && addSet(d, e)) || addExercise(d, m, 2);
      if (days.some((d) => withRoom(d, m, tryDay(d)))) changed = true;
    }

    // 3. Fréquence : deux séances par semaine pour chaque grand muscle
    if (needFreq) {
      for (const m of MAJOR_MUSCLES) {
        if (hitDays(m) >= 2) continue;
        const cands = days.filter((d) => !hits(d, m)).sort((a, b) => sessionSets(b.exercises, m) - sessionSets(a.exercises, m) || margin(b) - margin(a));
        let ok = false;
        for (const d of cands) {
          // Une série de plus sur un exercice qui travaille déjà le muscle, sinon un exercice direct
          const tryHere = () => {
            // D'abord ses propres exercices, puis ceux où il travaille en second (une série de tirage compte pour moitié en biceps)
            const own = [...d.exercises.filter((e) => e.muscles[0] === m), ...d.exercises.filter((e) => e.muscles.indexOf(m) > 0)];
            for (const e of own) {
              const undo: (() => void)[] = [];
              while (!hits(d, m) && addSet(d, e)) undo.push(() => { e.sets--; });
              if (hits(d, m)) return true;
              undo.forEach((u) => u());
            }
            return addExercise(d, m, 2);
          };
          // Pas assez de temps : on prend à des muscles qui ont de la marge, ou à défaut qui restent
          // au moins aussi bien servis que ce muscle ne l'était (le volume se répartit plus également)
          const recv = vol()[m];
          if (withRoom(d, m, tryHere) || withRoom(d, m, tryHere, (x) => Math.min(lo(x), recv))) { ok = true; break; }
        }
        if (ok) changed = true;
      }
    }
    if (!changed) break;
  }
  for (const d of days) if (d.exercises.length) d.exercises[d.exercises.length - 1].superset = false;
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
  // Force : chacun des trois mouvements testés (squat, développé couché, soulevé de terre) ouvre au moins une séance,
  // donc est travaillé lourd au moins une fois par semaine. On déplace en tête un mouvement absent des têtes de séance
  // dans une séance dont la tête est déjà doublée.
  // S'il n'y a pas de séance où le placer, il est travaillé lourd en 2e position.
  const heavySecond = new Set<string>();
  if (p.goal === 'strength' && p.equipment === 'gym') {
    for (const lift of ['squat', 'hpush', 'hinge']) {
      const leads = () => dayDefs.map((d) => d.t.slots[0]);
      if (leads().includes(lift)) continue;
      const i = dayDefs.map((_, j) => j).reverse().find((j) => dayDefs[j].t.slots.includes(lift) && leads().filter((x) => x === leads()[j]).length > 1);
      if (i === undefined) { if (lift !== 'hinge') heavySecond.add(lift); continue; }
      const t = dayDefs[i].t;
      dayDefs[i] = { ...dayDefs[i], t: { ...t, slots: [lift, ...t.slots.filter((x) => x !== lift)] } };
    }
  }
  const weekSeen: Record<string, number> = {};
  const days = dayDefs.map(({ t }) => {
    letterCount[t.name] = (letterCount[t.name] || 0) + 1;
    const used = new Set<string>();
    const exercises: GenExercise[] = [];
    t.slots.forEach((slot, k) => {
      const nth = weekSeen[slot] || 0;
      weekSeen[slot] = nth + 1;
      // Mouvement lourd : le premier de la séance, ou le soulevé de terre placé 2e quand il n'y a pas de squat avant lui
      const wantMain = isStrengthGoal(p.goal) && COMPOUND_SLOTS.has(slot) && (k === 0 || (p.goal === 'strength' && k === 1 && ((slot === 'hinge' && t.slots[0] !== 'squat') || heavySecond.has(slot))));
      // Socle identique d'une séance à l'autre : même variante pour les polyarticulaires (ou pour tout en mode "same")
      // Socle : même exercice à chaque séance. Ailleurs, la 1re apparition de l'emplacement dans la semaine
      // prend le meilleur exercice, les suivantes les variantes.
      const rank = variation === 'varied' ? nth : (variation === 'same' || COMPOUND_SLOTS.has(slot)) ? 0 : nth;
      const def = pickExercise(slot, rank, p, used, wantMain);
      if (!def) return;
      used.add(def.name);
      const type = def.type || (COMPOUND_SLOTS.has(slot) ? 'compound' : 'isolation');
      const isMain = wantMain && !!def.main;
      const sc = scheme(p.goal, isMain, type, def.hiRep, stabOf(def, slot));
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

  /** Ajoute un exercice d'un emplacement à une séance (variante suivante si l'emplacement existe déjà dans la semaine). */
  const addTo = (d: (typeof days)[number], slot: Slot): boolean => {
    const def = pickExercise(slot, days.flatMap((x) => x.exercises).filter((e) => e.slot === slot).length, p, new Set(d.exercises.map((e) => e.name)), false);
    if (!def) return false;
    const type = def.type || (COMPOUND_SLOTS.has(slot) ? 'compound' : 'isolation');
    const sc = scheme(p.goal, false, type, def.hiRep, stabOf(def, slot));
    d.exercises.push({ id: uid(), name: def.name, sets: baseSets, repMin: sc.repMin, repMax: sc.repMax, increment: def.inc, startWeight: 0,
      rest: sc.rest, rir: sc.rir ?? null, note: def.note || '', muscles: [...def.muscles], type, autoMuscles: false, superset: false,
      bw: !!def.bw, bwFactor: def.bw || 1, trend: !!def.trend, refs: def.refs || [], slot });
    return true;
  };
  // Séances qui travaillent déjà le muscle d'abord (un exercice de fessiers va sur une séance de jambes), puis les plus courtes
  // (d'abord celles où il travaille un peu sans y compter encore comme une séance : l'exercice ajoute une séance par semaine)
  const byRoom = (list: typeof days, m: MuscleId) => {
    const hits = (d: (typeof days)[number]) => { const x = sessionSets(d.exercises, m); return x > 0 && x < 2 ? 0 : x >= 2 ? 1 : 2; };
    return [...list].sort((a, b) => hits(a) - hits(b) || estimateMinutes(a.exercises) - estimateMinutes(b.exercises));
  };

  // Priorités : un exercice en plus sur les séances qui ont le plus de marge de temps
  for (const m of p.priorities || []) {
    const slot = slotFor(m, p.equipment);
    // Séances qui n'ont pas encore d'exercice de ce type, les plus courtes en durée d'abord (la moitié des séances, au moins une)
    const candidates = byRoom(days.filter((d) => !d.exercises.some((e) => e.slot === slot)), m);
    const half = Math.max(1, Math.floor(days.length / 2));
    for (const [i, d] of candidates.entries()) {
      // Pas plus qu'utile : on s'arrête quand le muscle atteint le haut de sa cible ;
      // au-delà de la moitié des séances, seulement s'il reste sous l'objectif des priorités
      const v = plannedVolume({ days }, p.days).vol[m];
      if (v >= T.max || (i >= half && v >= Math.min(T.max, T.min + 4))) break;
      if (sessionSets(d.exercises, m) + baseSets > SESSION_SET_CAP) continue;
      addTo(d, slot);
    }
  }

  // Muscle majeur sous sa cible sans aucun exercice direct (ex. fessiers en full body) : un exercice dédié,
  // sur la séance la plus courte. Le réglage de durée pourra le retirer si le temps manque.
  for (const m of MAJOR_MUSCLES) {
    if ((p.priorities || []).includes(m)) continue;
    if (days.some((d) => d.exercises.some((e) => e.muscles[0] === m))) continue;
    if (plannedVolume({ days }, p.days).vol[m] >= T.min) continue;
    const slot = slotFor(m, p.equipment);
    const d = byRoom(days.filter((x) => !x.exercises.some((e) => e.slot === slot)), m)[0];
    if (d) addTo(d, slot);
  }

  // Plafond par séance : on retire des séries là où un muscle dépasse ~11 séries (fractionnelles)
  for (const d of days) {
    for (let guard = 0; guard < 60; guard++) {
      const m = (Object.keys(MUSCLES) as MuscleId[]).find((mm) => sessionSets(d.exercises, mm) > SESSION_SET_CAP);
      if (!m) break;
      const e = d.exercises.filter((x) => x.muscles.includes(m) && x.sets > 2)
        .sort((a, b) => (a.muscles[0] === m ? 0 : 1) - (b.muscles[0] === m ? 0 : 1) || b.sets - a.sets)[0];
      if (!e) break;
      e.sets--;
    }
  }

  // Équilibrage du volume vers la cible
  const program = { days };
  for (let it = 0; it < 300; it++) {
    const { vol } = plannedVolume(program, p.days);
    let changed = false;
    for (const m of MAJOR_MUSCLES) {
      const prio = (p.priorities || []).includes(m);
      const lo = prio ? Math.min(T.max, T.min + 4) : T.min; // même objectif que le réglage de durée (prioFloor)
      const hi = T.max + (prio ? 2 : 0);
      const own = days.flatMap((d) => d.exercises.map((e) => ({ e, d }))).filter((x) => x.e.muscles[0] === m);
      if (!own.length) continue;
      if (vol[m] < lo) {
        // Une série de plus là où le muscle (et ses autres muscles) restent sous le plafond par séance
        const ok = ({ e, d }: { e: Exercise; d: Day }) => e.sets < 5 && e.muscles.every((mm, i) => sessionSets(d.exercises, mm) + (i === 0 ? 1 : 0.5) <= SESSION_SET_CAP);
        // …sur la séance qui a le plus de marge de temps, puis l'exercice qui a le moins de séries
        const room = (x: { e: Exercise; d: Day }) => estimateMinutes(x.d.exercises) - p.duration;
        const e = own.filter(ok).sort((a, b) => Math.sign(room(a)) - Math.sign(room(b)) || a.e.sets - b.e.sets)[0]?.e;
        if (e) { e.sets++; changed = true; }
      } else if (vol[m] > hi + 1) {
        const e = own.map((x) => x.e).filter((x) => x.sets > 2).sort((a, b) => b.sets - a.sets)[0];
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
  const floorOf = (_e: Exercise) => 2; // une série isolée apporte peu : mieux vaut retirer l'exercice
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
    const removeOne = (prio: boolean, keepHalf = false): boolean => {
      const list = removable(prio).filter((x) => !keepHalf || half(x.e, x.e.sets));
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
    // Un muscle ne descend sous la moitié du bas de sa cible qu'en dernier recours
    const half = (e: Exercise, minus: number) => vol[e.muscles[0]] - minus >= T.min / 2 - 1e-9;
    const steps: (() => boolean)[] = [
      () => { const l = reducible(false, true); if (!l.length) return false; bySurplus(l).sets--; return true; }, // 1. autres muscles au-dessus de leur minimum
      () => { const l = reducible(true, true); if (!l.length) return false; bySurplus(l).sets--; return true; }, // 2. prioritaire au-dessus de son objectif
      () => { const l = reducible(false, false).filter((e) => half(e, 1)); if (!l.length) return false; bySurplus(l).sets--; return true; }, // 3. autres muscles, sans passer sous la moitié de la cible
      () => removeOne(false, true), // 4. retirer un accessoire d'un autre muscle, sans passer sous la moitié de la cible
      () => { const l = reducible(true, false).filter((e) => vol[e.muscles[0]] - 1 >= T.min - 1e-9); if (!l.length) return false; bySurplus(l).sets--; return true; }, // prioritaire jusqu'au bas de la cible
      () => { const l = reducible(false, false); if (!l.length) return false; bySurplus(l).sets--; return true; }, // autres muscles jusqu'au plancher
      () => removeOne(false), // retirer un accessoire d'un autre muscle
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

  // Réparation finale : le réglage de durée a pu laisser du temps libre, des muscles sous la cible ou travaillés
  // une seule fois par semaine, ou au contraire des muscles très au-delà. Chaque modification est annulée si elle
  // fait dépasser la durée ou le plafond de séries par séance.
  mergeIsolation(days);
  repair(days, p, T, addTo);
  mergeIsolation(days);

  // Nettoyage des champs internes (on garde `slot` pour proposer des alternatives)
  for (const d of days) for (const e of d.exercises) { delete e.trend; delete e.refs; }

  const notes: Note[] = [];
  notes.push({ text: `${split.name} sur ${p.days} jours : chaque muscle est travaillé environ 2 fois par semaine, ce qui répartit le volume et garde des séries de qualité.`, refs: ['schoenfeld2016freq', 'pelland2024'] });
  const g = {
    hypertrophy: 'Polyarticulaires en 6–10 reps (8–12 sur machine), isolation en 10–20 reps, à 1–2 reps de l\'échec : toutes ces fourchettes construisent du muscle si on s\'approche de l\'échec.',
    strength: 'Mouvement principal lourd (3–5 reps, 3–3:30 de repos), secondaires en 5–8 : les charges lourdes développent davantage la force maximale.',
    powerbuilding: 'Un mouvement lourd en début de séance (4–6 reps) pour la force, puis du travail en 6–15 reps pour le muscle.',
    general: 'Fourchettes modérées (8–15 reps) en gardant ~3 reps en réserve : progression régulière, peu de fatigue.',
  }[p.goal];
  notes.push({ text: g, refs: ['schoenfeld2017load', 'refalo2023'] });
  const all = days.flatMap((d) => d.exercises);
  const has = (re: RegExp) => all.some((e) => re.test(e.name));
  if (p.equipment !== 'bw') {
    const sel = {
      hypertrophy: 'Polyarticulaires sur machines, poulies ou avec appui quand c\'est possible. Pour le muscle, machines et poids libres font jeu égal. Les machines demandent moins d\'équilibre et de technique, chargent moins le dos et permettent d\'aller près de l\'échec en sécurité. Squat barre, soulevé de terre et rowing barre restent disponibles via « Changer ».',
      general: 'Exercices stables (machines, poulies, appuis) en priorité : aussi efficaces que les poids libres, plus simples à apprendre et moins fatigants pour le dos.',
      strength: 'Squat, développé couché et soulevé de terre à la barre : la force progresse surtout sur le geste et l\'outil entraînés. Le soulevé de terre revient une fois par semaine, car c\'est le plus fatigant. Les accessoires restent stables.',
      powerbuilding: 'Barre sur les mouvements de force (squat, développé couché, mouvement de tête de séance), car la force est spécifique à l\'outil. Le reste sur machines et poulies : même hypertrophie, moins de fatigue.',
    }[p.goal];
    notes.push({ text: sel, refs: ['haugen2023'] });
  }
  // Couverture des régions que les polyarticulaires laissent de côté
  const cover: string[] = [];
  const coverRefs: string[] = [];
  if (has(/^Leg extension|Sissy/)) { cover.push('leg extension pour le droit fémoral, que le squat développe peu'); coverRefs.push('zabaleta2021'); }
  if (has(/[Ll]eg curl|Nordic/) && has(/roumain|Extension de hanche|Soulevé de terre/)) { cover.push('flexion de genou et charnière de hanche pour les ischios, que le squat ne fait pas grossir'); coverRefs.push('kubo2019', 'maeo2021'); }
  if (has(/^Mollets/)) { cover.push('mollets debout, nettement plus efficaces qu\'assis pour les jumeaux'); coverRefs.push('kinoshita2023'); }
  if (cover.length) notes.push({ text: `Jambes complètes : ${cover.join(' ; ')}.`, refs: coverRefs });
  notes.push({ text: `Volume réglé sur ta cible ${T.label.toLowerCase()} (${T.range} séries dures / muscle / semaine, ${SESSION_SET_CAP} au plus par séance)${(p.priorities || []).length ? `, avec un bonus pour tes priorités (${p.priorities.map((m) => MUSCLES[m]).join(', ')})` : ''}.`, refs: p.volume === 'efficient' ? ['iversen2021', 'pelland2024', 'remmert2025'] : ['schoenfeld2017vol', 'pelland2024', 'remmert2025'] });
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
    program: { id: uid(), name, days, musclesRev: 2, meta: { generated: true, createdAt: Date.now(), ...p, priorities: [...(p.priorities || [])] } },
    notes,
  };
}
