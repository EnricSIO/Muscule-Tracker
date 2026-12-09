import type { Exercise, Settings, Target, HistItem, SetLog, Program, MuscleId, Note, ExType, Trend, VolumeTarget } from './types';
import { isNum } from './util';

/* ============================================================
   Moteur de recommandation "science-based".
   Fonctions pures : aucune dépendance à l'état de l'app.

   Principes (voir REFS) :
   1. Effort mesuré en RIR (répétitions en réserve) — Zourdos 2016, Helms 2016.
   2. Les séries efficaces finissent à ~0–3 RIR ; l'échec systématique n'apporte
      pas plus de force et coûte en fatigue — Refalo 2023, Robinson 2024.
   3. Charge prescrite à partir du 1RM estimé : 1RM ≈ charge × (1 + (reps + RIR) / k), k ≈ 35 (48 à la presse)
      (Epley, en comptant les reps en réserve), lissé sur les dernières séances.
   4. Double progression : +reps dans la fourchette, puis +charge recalculée.
   5. Volume ≥ 10 séries dures / muscle / semaine, rendements décroissants au-delà
      de ~20 — Schoenfeld 2017, Pelland 2024. Fréquence ≥ 2×/semaine pour répartir.
   6. Repos 2–3 min sur les polyarticulaires — Schoenfeld 2016, Singer 2024.
   7. Décharge quand la performance baisse — consensus Bell 2023.
   ============================================================ */

export const MUSCLES: Record<MuscleId, string> = {
  chest: 'Pectoraux', lats: 'Dorsaux', upperback: 'Haut du dos',
  frontdelts: 'Épaules avant', sidedelts: 'Épaules latérales', reardelts: 'Épaules arrière',
  biceps: 'Biceps', triceps: 'Triceps', quads: 'Quadriceps', hams: 'Ischios', glutes: 'Fessiers', calves: 'Mollets', abs: 'Abdos',
};
/** Ce que recouvre chaque muscle, pour les listes de choix et les explications. */
export const MUSCLE_DETAIL: Partial<Record<MuscleId, string>> = {
  lats: 'grand dorsal : tractions, tirages vers le bas',
  upperback: 'trapèzes et rhomboïdes : rowings, haussements d\'épaules',
  frontdelts: 'deltoïde antérieur : développés',
  sidedelts: 'deltoïde latéral : élévations latérales',
  reardelts: 'deltoïde postérieur : oiseau, face pull, rowings',
};
const ZERO = Object.freeze(Object.fromEntries((Object.keys(MUSCLES) as MuscleId[]).map((m) => [m, 0]))) as Record<MuscleId, number>;
/** Un compteur à zéro par muscle (copie d'un modèle : appelé des millions de fois par le générateur). */
export const zeroMuscles = (): Record<MuscleId, number> => ({ ...ZERO });
/**
 * Muscles suivis (cible de volume, fréquence). L'avant d'épaule n'y est pas : les développés
 * (couché, incliné, militaire) le travaillent déjà beaucoup, un exercice direct est rarement utile.
 */
export const MAJOR_MUSCLES: MuscleId[] = ['chest', 'lats', 'upperback', 'sidedelts', 'reardelts', 'quads', 'hams', 'glutes', 'biceps', 'triceps'];
/** Les deux muscles du dos, ensemble face aux pectoraux pour l'équilibre poussée / tirage. */
export const BACK_MUSCLES: MuscleId[] = ['lats', 'upperback'];
/**
 * Volume de tirage comparable aux pectoraux, pour l'équilibre poussée / tirage : une série de traction
 * ou de rowing compte 1 sur son muscle principal et 0,5 sur l'autre muscle du dos (1,5 au total).
 */
export const backVolume = (vol: Record<MuscleId, number>): number => (vol.lats + vol.upperback) / 1.5;

// [motif, muscle principal, muscles secondaires, type] — l'ordre compte (le plus spécifique d'abord).
// Un muscle secondaire compte pour une demi-série (Pelland 2026). Les tirages verticaux visent les dorsaux ;
// les rowings le haut du dos (trapèzes, rhomboïdes) et l'arrière d'épaule, les dorsaux d'autant plus que
// les coudes restent près du corps (rowing haltère, prise serrée).
export const EXERCISE_LIBRARY: [RegExp, MuscleId, MuscleId[], ExType][] = [
  [/leg ?curl|curl (allong|assis|ischio)|ischio|nordic/i, 'hams', [], 'isolation'],
  [/leg ?ext|extension (des )?(jambes|quadri)|sissy/i, 'quads', [], 'isolation'],
  [/roumain|jambes tendues|rdl|good ?morning/i, 'hams', ['glutes'], 'compound'],
  // Trap bar : buste plus droit, genoux plus fléchis, les quadriceps travaillent davantage
  [/(soulev|deadlift).*(trap|hex)|(trap|hex).?bar/i, 'glutes', ['quads', 'hams', 'upperback'], 'compound'],
  [/soulev|deadlift|\bsdt\b/i, 'glutes', ['hams', 'upperback'], 'compound'],
  // Hip thrust et pont : fessiers seuls, les ischios ne grossissent quasiment pas (Plotkin 2023, IRM)
  [/hip ?thrust|pont fessier|glute/i, 'glutes', [], 'compound'],
  [/lombaire|hyperext|extension (de|des) hanche/i, 'glutes', ['hams'], 'compound'],
  [/squat|presse|leg ?press|hack|fente|lunge|bulgare|step/i, 'quads', ['glutes'], 'compound'],
  [/mollet|calf|calves/i, 'calves', [], 'isolation'],
  [/écart|ecart|fly|pec ?deck|butterfly|cross/i, 'chest', [], 'isolation'],
  [/dips/i, 'chest', ['triceps', 'frontdelts'], 'compound'],
  [/développé (couché|incliné|décliné|haltères)|developpe (couche|incline)|bench|pompes? (?!piqu)|^pompes?$|push.?up|chest press/i, 'chest', ['triceps', 'frontdelts'], 'compound'],
  [/militaire|overhead|ohp|développé (assis|épaule)|arnold|shoulder press|pompes? piqu|pike|handstand/i, 'frontdelts', ['triceps', 'sidedelts'], 'compound'],
  [/(élévation|elevation)s? (frontale|avant)|front raise/i, 'frontdelts', [], 'isolation'],
  [/oiseau|rear delt|face ?pull|arrière d.épaule|reverse fly/i, 'reardelts', ['upperback'], 'isolation'],
  [/traction|pull.?up|chin|tirage (vertical|poitrine|nuque|prise)|pull.?down|^tirage$/i, 'lats', ['biceps', 'upperback'], 'compound'],
  [/rowing (haltère|unilat|kroc)|row (one|single)|rowing.*(serrée|supination|neutre)|tirage horizontal.*serr/i, 'lats', ['upperback', 'biceps'], 'compound'],
  [/rowing|row\b|rameur|tirage horizontal|tbar|t-bar|rowing inversé|inverted/i, 'upperback', ['lats', 'reardelts', 'biceps'], 'compound'],
  // Après les tirages : « Rowing haltère unilatéral » contient « latéral »
  [/élévation|elevation|lateral|latéral|y.?raise/i, 'sidedelts', [], 'isolation'],
  [/pull.?over/i, 'lats', [], 'isolation'],
  [/shrug|haussement/i, 'upperback', [], 'isolation'],
  [/curl|biceps/i, 'biceps', [], 'isolation'],
  [/triceps|barre au front|skull|pushdown|kick.?back|extension/i, 'triceps', [], 'isolation'],
  [/crunch|gainage|planche|abdo|relevé|releve|ab ?wheel|roulette/i, 'abs', [], 'isolation'],
];

const LEGACY_BACK: MuscleId[] = ['lats', 'upperback'];
const LEGACY_SHOULDERS: MuscleId[] = ['sidedelts', 'frontdelts', 'reardelts'];
/**
 * Convertit une liste de muscles d'une ancienne version (« Dos », « Épaules ») vers les muscles actuels,
 * d'après le nom de l'exercice : « Dos » devient le muscle du dos que l'exercice vise (dorsaux pour une
 * traction, haut du dos pour un rowing), « Épaules » la partie de l'épaule visée. Sans indice, dorsaux
 * et épaules latérales. Les doublons sont retirés, l'ordre (principal d'abord) est gardé.
 */
export function migrateMuscles(muscles: string[], name: string | undefined): MuscleId[] {
  if (!muscles.some((m) => m === 'back' || m === 'shoulders')) return muscles.filter((m): m is MuscleId => m in MUSCLES);
  const inf = inferExercise(name)?.muscles || [];
  const pick = (family: MuscleId[], fallback: MuscleId) => inf.find((m) => family.includes(m)) || fallback;
  const out: MuscleId[] = [];
  for (const m of muscles) {
    const x = m === 'back' ? pick(LEGACY_BACK, 'lats') : m === 'shoulders' ? pick(LEGACY_SHOULDERS, 'sidedelts') : m;
    if (x in MUSCLES && !out.includes(x as MuscleId)) out.push(x as MuscleId);
  }
  return out;
}

/**
 * Ancienne limite à 2 muscles par exercice : une liste enregistrée cohérente avec la bibliothèque
 * (tous ses muscles y figurent) est complétée par les muscles qui manquaient, sans changer son ordre.
 * Ex. soulevé de terre [Ischios, Haut du dos] → [Ischios, Haut du dos, Fessiers].
 * Une liste qui s'en écarte (choix de l'utilisateur) reste telle quelle.
 */
export function completeMuscles(muscles: MuscleId[], name: string | undefined): MuscleId[] {
  const inf = inferExercise(name)?.muscles;
  if (!inf || !muscles.length || !muscles.every((m) => inf.includes(m))) return muscles;
  return [...muscles, ...inf.filter((m) => !muscles.includes(m))];
}

/** Exercices au poids du corps (lestables) : part du poids du corps déplacée. */
export function inferBodyweight(name: string | undefined): number {
  const n = name || '';
  if (/traction|pull.?up|chin|dips|muscle.?up/i.test(n)) return 1;
  if (/pompe|push.?up/i.test(n)) return 0.65;
  return 0;
}

export function inferExercise(name: string | undefined): { muscles: MuscleId[]; type: ExType } | null {
  for (const [re, primary, secondary, type] of EXERCISE_LIBRARY) {
    if (re.test(name || '')) return { muscles: [primary, ...secondary], type };
  }
  return null;
}

export const REFS: Record<string, string> = {
  zourdos2016: 'Zourdos et al. (2016). Échelle d\'effort basée sur les répétitions en réserve (RIR). J Strength Cond Res.',
  helms2016: 'Helms et al. (2016). Application de l\'échelle RIR à la programmation de l\'entraînement. Strength Cond J.',
  refalo2023: 'Refalo et al. (2023). Proximité de l\'échec et hypertrophie : revue systématique et méta-analyse. Sports Med.',
  robinson2024: 'Robinson et al. (2024). Dose-réponse entre proximité de l\'échec, force et hypertrophie : méta-régressions. Sports Med.',
  schoenfeld2017vol: 'Schoenfeld, Ogborn & Krieger (2017). Dose-réponse du volume hebdomadaire sur l\'hypertrophie : méta-analyse. J Sports Sci.',
  pelland2024: 'Pelland et al. (2026). Dose-réponse de l\'entraînement : volume et fréquence hebdomadaires, méta-régressions (rendements décroissants ; la fréquence compte surtout pour la force). Sports Med 56:481–505.',
  coleman2024: 'Coleman et al. (2024). Une semaine de décharge (arrêt complet) en milieu de programme : un peu moins de force, pas plus de muscle. PeerJ.',
  halonen2024: 'Halonen et al. (2024). Une pause de 10 semaines : les pertes sont rattrapées en ~5 semaines, même résultat final qu\'en continu. Scand J Med Sci Sports.',
  russo2025: 'Russo et al. (2025). Précision de l\'échelle RIR : meilleure près de l\'échec et à charge lourde, moins bonne quand les reps augmentent. Revue systématique.',
  senna2011: 'Senna et al. (2011). Durée du repos et performance : à charge égale, les reps baissent dès la 2e série avec 1 min de repos, dès la 3e avec 3–5 min. J Strength Cond Res.',
  refalo2024: 'Refalo et al. (2024). Échec ou 1–2 RIR : hypertrophie similaire chez des pratiquants entraînés, plus de fatigue à l\'échec. J Sports Sci.',
  hickmott2022: 'Hickmott et al. (2022). Autorégulation de la charge et du volume : gains de force au moins équivalents à une prescription en pourcentage. Sports Med Open.',
  ribeiro2021: 'Ribeiro et al. (2021). Un échauffement spécifique court (2 séries à ~40 % et ~80 % de la charge) améliore la vitesse des premières reps. J Men\'s Health.',
  currier2023: 'Currier et al. (2023). Prescriptions de musculation : méta-analyse en réseau (178 études). Force : charges > 80 % 1RM, plusieurs séries ; muscle : toutes les prescriptions se valent à peu près. Br J Sports Med 57:1211–1220.',
  lopez2021: 'Lopez et al. (2021). Charge et hypertrophie : méta-analyse en réseau. Muscle indépendant de la charge (séries à l\'échec) ; force meilleure avec des charges lourdes. Med Sci Sports Exerc 53:1206–1216.',
  grgic2022: 'Grgic et al. (2022). Échec ou non : pas de différence de force ni d\'hypertrophie dans l\'ensemble ; léger plus pour l\'échec chez les entraînés. J Sport Health Sci.',
  vieira2021: 'Vieira et al. (2021). L\'entraînement jusqu\'à l\'échec génère nettement plus de fatigue. Sports Med.',
  bazvalle2022: 'Baz-Valle et al. (2022). Volume hebdomadaire et hypertrophie : 12–20 séries par muscle comme repère chez les entraînés. J Hum Kinet.',
  schoenfeld2019freq: 'Schoenfeld, Grgic & Krieger (2019). À volume égal, la fréquence par muscle change peu l\'hypertrophie : à choisir selon ses préférences. J Sports Sci.',
  grgic2017rest: 'Grgic et al. (2017). Repos courts vs longs : les deux font progresser, possible avantage aux repos longs chez les entraînés. Eur J Sport Sci.',
  nunes2021: 'Nunes et al. (2021). Ordre des exercices : la force progresse le plus sur les exercices faits en premier ; pas d\'effet sur l\'hypertrophie. Eur J Sport Sci.',
  schoenfeld2015tempo: 'Schoenfeld, Ogborn & Krieger (2015). Durée de répétition de 0,5 à 8 s : hypertrophie similaire ; très lent (> 10 s) moins bon. Sports Med.',
  plotkin2022: 'Plotkin et al. (2022). Progresser en reps ou en charge : adaptations similaires sur 8 semaines. PeerJ.',
  coleman2022drop: 'Coleman et al. (2022) ; Sødal et al. (2023). Séries dégressives (drop sets) : force et hypertrophie similaires en moins de temps. Int J Strength Cond ; Sports Med Open.',
  zhang2025superset: 'Zhang et al. (2025). Supersets vs séries classiques (19 études) : force et hypertrophie similaires, séance plus courte, mais plus d\'effort perçu. Sports Med.',
  iversen2024: 'Iversen et al. (2024). Supersets de polyarticulaires lourds : gains de force maximale un peu moindres qu\'en séries classiques. J Strength Cond Res 38:1372–1378.',
  roberts2020: 'Roberts, Nuckols & Krieger (2020). Femmes et hommes : hypertrophie et force du bas du corps relatives similaires ; plus de force relative du haut du corps chez les femmes. J Strength Cond Res 34:1448–1460.',
  spiering2021: 'Spiering et al. (2021). Dose minimale pour maintenir : l\'intensité est la variable clé ; fréquence et volume peuvent baisser fortement. J Strength Cond Res.',
  schumann2022: 'Schumann et al. (2022). Cardio + musculation : pas de frein sur la masse musculaire ni la force maximale (43 études) ; seule la puissance peut en pâtir. Sports Med 52:601–612.',
  zourdos2021: 'Zourdos et al. (2021). Précision du RIR en cours de série : plus il y a de reps, plus l\'erreur augmente ; l\'ancienneté ne change pas grand-chose. J Strength Cond Res.',
  reynolds2006: 'Reynolds, Gordon & Robergs (2006). Prédire le 1RM : plus fiable à partir de séries de ≤ 10 reps. J Strength Cond Res 20:584–592.',
  borde2015: 'Borde, Hortobágyi & Granacher (2015). Seniors : meilleurs gains de force vers 70–79 % du 1RM, 2–3 séries, 7–9 reps. Sports Med.',
  lml2025: 'Méta-analyses 2025 (longueur musculaire) : léger avantage hypertrophique à l\'entraînement en position étirée, effets faibles et peu d\'études.',
  partials2025: 'Essai randomisé (PeerJ, 2025). Partielles en position étirée vs amplitude complète : adaptations similaires chez des pratiquants entraînés.',
  schoenfeld2017load: 'Schoenfeld et al. (2017). Charges lourdes vs légères sur la force et l\'hypertrophie : méta-analyse. J Strength Cond Res.',
  schoenfeld2016freq: 'Schoenfeld, Ogborn & Krieger (2016). Fréquence d\'entraînement et hypertrophie : méta-analyse. Sports Med.',
  schoenfeld2016rest: 'Schoenfeld et al. (2016). Des repos plus longs (3 min vs 1 min) augmentent force et hypertrophie. J Strength Cond Res.',
  singer2024: 'Singer et al. (2024). Durée du repos entre séries et hypertrophie : méta-analyse bayésienne. Front Sports Act Living.',
  bell2023: 'Bell et al. (2023). Intégrer la décharge (deload) dans l\'entraînement : consensus Delphi international. Sports Med Open.',
  weakley2017: 'Weakley et al. (2017). Supersets vs séries classiques : volume similaire en moins de temps. Eur J Appl Physiol.',
  iversen2021: 'Iversen et al. (2021). Pas le temps ? Concevoir un entraînement efficace en temps pour la force et l\'hypertrophie. Sports Med.',
  maeo2021: 'Maeo et al. (2021). Plus d\'hypertrophie des ischios avec le leg curl assis qu\'allongé (muscle plus étiré). Med Sci Sports Exerc.',
  maeo2023: 'Maeo et al. (2023). Hypertrophie du triceps nettement supérieure avec l\'extension bras au-dessus de la tête. Eur J Sport Sci.',
  pedrosa2022: 'Pedrosa et al. (2022). Les amplitudes partielles en position allongée donnent d\'excellents résultats (leg extension). Eur J Sport Sci.',
  wolf2023: 'Wolf et al. (2023). Amplitude partielle vs complète : revue systématique et méta-analyse (avantage aux longueurs musculaires longues). Int J Strength Cond.',
  kassiano2023: 'Kassiano et al. (2023). Plus d\'hypertrophie des mollets avec des partielles en position étirée. J Strength Cond Res.',
  plotkin2023: 'Plotkin et al. (2023). Hip thrust et squat (IRM) : hypertrophie des fessiers similaire ; plus de quadriceps et d\'adducteurs avec le squat, presque rien aux ischios dans les deux cas. Front Physiol 14:1279170.',
  grgic2018: 'Grgic et al. (2018). Fréquence d\'entraînement et gains de force : revue systématique et méta-analyse. Sports Med.',
  kassiano2022: 'Kassiano et al. (2022). Varier les exercices favorise-t-il les gains ? Revue systématique. J Strength Cond Res.',
  ebben2011: 'Ebben et al. (2011). Les pompes mobilisent environ 64 % du poids du corps. J Strength Cond Res.',
  halperin2022: 'Halperin et al. (2022). Précision de l\'estimation des reps restantes avant l\'échec : revue et méta-analyse. Sports Med.',
  bosquet2013: 'Bosquet et al. (2013). Effets de l\'arrêt de l\'entraînement sur la performance musculaire : méta-analyse. Scand J Med Sci Sports.',
  bickel2011: 'Bickel, Cross & Bamman (2011). Un volume réduit (≈ 1/3) suffit à conserver les acquis si l\'intensité est maintenue. Med Sci Sports Exerc.',
  williams2017: 'Williams et al. (2017). Entraînement périodisé vs non périodisé sur la force maximale : méta-analyse (avantage à la périodisation). Sports Med.',
  moesgaard2022: 'Moesgaard et al. (2022). Périodisation à volume égal : léger plus pour la force (surtout l\'ondulatoire chez les entraînés), pas de différence nette sur l\'hypertrophie. Sports Med.',
  helms2018: 'Helms et al. (2018). Charges guidées par le RPE/RIR vs pourcentages du 1RM dans un programme périodisé : gains au moins équivalents avec le RIR. Front Physiol.',
  epley1985: 'Epley (1985). Formule d\'estimation du 1RM : charge × (1 + reps / 30) ; constante ajustée ici sur Nuzzo 2024.',
  haugen2023: 'Haugen et al. (2023). Poids libres vs machines : méta-analyse de 13 études (1 016 personnes). Hypertrophie et force similaires ; la force progresse surtout sur l\'outil utilisé. BMC Sports Sci Med Rehabil 15:103.',
  zabaleta2021: 'Zabaleta-Korta et al. (2021). Essai randomisé : le leg extension fait grossir le droit fémoral dans ses trois régions, le squat (Smith) surtout le vaste latéral. J Sports Sci 39(20):2298–2304.',
  kubo2019: 'Kubo et al. (2019). Squat complet vs demi-squat (IRM) : quadriceps similaires, plus de fessiers et d\'adducteurs en descendant bas, aucune croissance des ischios. Eur J Appl Physiol 119:1933–1942.',
  kinoshita2023: 'Kinoshita et al. (2023). Mollets debout vs assis (12 semaines, IRM) : jumeaux +9 à +12 % debout contre +1 à +2 % assis ; soléaire similaire. Front Physiol 14:1272106.',
  kassiano2025: 'Kassiano et al. (2025). Unilatéral vs bilatéral : méta-analyse. Hypertrophie similaire ; la force progresse surtout dans la forme entraînée. Sports Med 55(4):923–936.',
  remmert2025: 'Remmert et al. (2025, prépublication). Méta-régression du volume par séance : rendements décroissants au-delà de ~11 séries (fractionnelles) par muscle et par séance pour l\'hypertrophie, ~2 séries directes pour la force. SportRxiv.',
  nuzzo2024: 'Nuzzo et al. (2024). Reps possibles selon le % du 1RM : méta-régression de 269 études (7 289 personnes). ~5 reps à 90 %, ~15 à 70 % ; nettement plus à la presse à cuisses. Sports Med 54:303–321.',
};

/* ---------- Petits utilitaires ---------- */

/**
 * Constante de la formule d'Epley, 1RM = charge × (1 + reps à l'échec / k), ajustée sur la méta-régression de
 * Nuzzo et al. (2024, 269 études) : ~5 reps à 90 % et ~15 à 70 % du 1RM en général (k ≈ 35 ; développé couché ≈ 34),
 * mais ~9 / ~13 / ~19 reps à 90 / 80 / 70 % à la presse à cuisses (k ≈ 48). Epley d'origine : k = 30.
 */
export const EPLEY_K = 35;
export const LEG_PRESS_K = 48;
export function repsK(ex?: { name?: string } | null): number {
  return ex?.name && /presse\s*(à|a)?\s*cuisses|leg\s*press/i.test(ex.name) ? LEG_PRESS_K : EPLEY_K;
}

export const sci = {
  round(x: number, step: number) { const s = step > 0 ? step : 2.5; return Math.round(x / s) * s; },
  mean(a: number[]) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; },
  clamp(x: number, lo: number, hi: number) { return Math.min(hi, Math.max(lo, x)); },
  fmt(n: number) { return (Math.round(n * 100) / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 }); },
  e1rm(w: number, reps: number, rir?: number, k = EPLEY_K) { return w > 0 && reps > 0 ? w * (1 + (reps + (rir || 0)) / k) : 0; },
  loadFor(e1: number, reps: number, rir: number, k = EPLEY_K) { return e1 / (1 + (reps + rir) / k); },
};

type ExLike = Partial<Exercise>;
export function exerciseType(ex: ExLike): ExType {
  return ex.type || inferExercise(ex.name)?.type || 'compound';
}
export function exerciseMuscles(ex: ExLike): MuscleId[] {
  if (Array.isArray(ex.muscles) && ex.muscles.length) return ex.muscles;
  return inferExercise(ex.name)?.muscles || [];
}
/** RIR cible : 2 sur les polyarticulaires (3 en objectif force), 1 sur l'isolation. */
export function targetRir(ex: ExLike, settings: Pick<Settings, 'goal'> | { goal?: string }): number {
  if (isNum(ex.rir)) return ex.rir;
  const compound = exerciseType(ex) === 'compound';
  if (!compound) return 1;
  return settings.goal === 'strength' ? 3 : 2;
}
/** Repos conseillé si non précisé. */
export function defaultRest(ex: ExLike): number {
  return exerciseType(ex) === 'compound' ? 150 : 90;
}
/**
 * Repos APRÈS une série de cet exercice.
 * Dans un superset, c'est le repos avant l'exercice suivant du superset :
 * 0 = enchaîner, sinon superset "alterné" (A → repos → B → repos → A…).
 */
export function restAfter(ex: Partial<Exercise>, fallback?: number): number {
  if (isNum(ex.rest)) return ex.rest;
  if (ex.superset) return 0;
  return fallback ?? defaultRest(ex);
}
export const SET_SECONDS = 40; // durée moyenne d'une série
/** Indices des exercices regroupés en supersets : [[0], [1, 2], [3]…] */
export function supersetGroups(exs: Partial<Exercise>[]): number[][] {
  const groups: number[][] = [];
  let cur: number[] = [];
  exs.forEach((ex, i) => { cur.push(i); if (!(ex.superset && i < exs.length - 1)) { groups.push(cur); cur = []; } });
  return groups;
}
/** Repos effectif entre deux séries du MÊME exercice (en tenant compte des supersets). */
export function effectiveRests(exs: Partial<Exercise>[], fallback?: number): number[] {
  const out = exs.map(() => 0);
  for (const g of supersetGroups(exs)) {
    const cycle = g.reduce((t, i) => t + restAfter(exs[i], fallback) + SET_SECONDS, 0) - SET_SECONDS;
    g.forEach((i) => { out[i] = cycle; });
  }
  return out;
}
/** Durée estimée d'une séance en minutes (échauffement compris). setsOf(ex, i) permet de simuler moins de séries. */
export function estimateMinutes(exs: Partial<Exercise>[], fallback?: number, setsOf: (ex: Partial<Exercise>, i: number) => number = (ex) => ex.sets || 0): number {
  let secs = 300; // échauffement général
  for (const g of supersetGroups(exs)) {
    for (const i of g) {
      const n = setsOf(exs[i], i);
      secs += n * (SET_SECONDS + restAfter(exs[i], fallback));
    }
  }
  return Math.round(secs / 60);
}

/**
 * RIR d'une série pour les calculs : 0 si poussée à l'échec, la cible `q` si non noté.
 * Le biais personnel de RIR (calibration) est appliqué avant, par `adjust`.
 */
export const setRir = (s: SetLog, q: number): number => {
  if (s.fail) return 0;
  return isNum(s.rir) ? Math.max(0, s.rir) : q;
};

/**
 * Calibration : sur une série poussée à l'échec, la personne estime son RIR en arrivant à `at` reps.
 * RIR réel = reps totales − at. Biais = réel − estimé (médiane, rétrécie vers 0 tant qu'il y a peu de mesures).
 */
export function computeRirBias(samples: SetLog[]): { bias: number; raw: number; n: number } {
  const vals = samples.flatMap((x) => (isNum(x.est) && isNum(x.at) && x.reps >= x.at ? [(x.reps - x.at) - x.est] : []));
  if (!vals.length) return { bias: 0, raw: 0, n: 0 };
  vals.sort((a, b) => a - b);
  const mid = Math.floor(vals.length / 2);
  const med = vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
  const shrunk = med * (vals.length / (vals.length + 2));
  return { bias: vals.length >= 2 ? Math.round(sci.clamp(shrunk, -2, 3) * 2) / 2 : 0, raw: med, n: vals.length };
}
export const workSets = (entry: { sets: SetLog[] }) => {
  const w = Math.max(...entry.sets.map((s) => s.weight));
  return { w, sets: entry.sets.filter((s) => s.weight === w) };
};

/** Bilan d'une séance passée pour un exercice qui prévoit `planned` séries. */
export interface Verdict { w: number; work: SetLog[]; reps: number[]; reported: boolean; avgRir: number; allTop: boolean; failed: boolean; hard: boolean }

/**
 * Juge une séance passée. Seules les `planned` premières séries comptent : si la séance d'avant
 * en avait plus (même exercice dans une séance plus chargée), les dernières, faites sous la fatigue,
 * ne doivent pas freiner une séance qui en prévoit moins.
 */
export function judge(entry: { sets: SetLog[] }, ex: Pick<Exercise, 'repMin' | 'repMax'>, planned: number, q: number): Verdict {
  const { w, sets } = workSets(entry);
  const work = sets.slice(0, planned);
  const reps = work.map((s) => s.reps);
  // Une série volontairement poussée à l'échec ne compte pas comme "trop dure" : on l'exclut de la moyenne d'effort
  const effort = work.filter((s) => !s.fail);
  const reported = effort.some((s) => isNum(s.rir));
  const avgRir = effort.length ? sci.mean(effort.map((s) => setRir(s, q))) : q;
  const allTop = work.length >= planned && work.every((s) => s.reps >= ex.repMax);
  // À charge égale, perdre 1 rep sur les séries suivantes est normal (fatigue, Senna 2011) : seule la 1re série doit atteindre le bas de la fourchette
  const failed = work.length < planned || work.some((s, i) => s.reps < ex.repMin - (i > 0 ? 1 : 0));
  const hard = failed || (reported && avgRir < q - 1);
  return { w, work, reps, reported, avgRir, allTop, failed, hard };
}
/** 1RM estimé d'une séance, en tenant compte des reps en réserve. */
export function entryE1(entry: { sets: SetLog[] }, q: number, k = EPLEY_K): number {
  return Math.max(0, ...entry.sets.map((s) => sci.e1rm(s.weight, s.reps, setRir(s, q), k)));
}
/** 1RM lissé sur les 3 dernières séances (pondération 60/25/15) pour limiter le bruit d'un jour. */
export function smoothedE1(hist: HistItem[], q: number, k = EPLEY_K): number {
  const vals = hist.slice(0, 3).map((h) => entryE1(h.entry, q, k)).filter((v) => v > 0);
  if (!vals.length) return 0;
  const wts = [0.6, 0.25, 0.15];
  let s = 0; let t = 0;
  vals.forEach((v, i) => { s += v * wts[i]; t += wts[i]; });
  return s / t;
}

/* ---------- Recommandation pour la prochaine séance ---------- */

/**
 * @param ex       exercice du programme
 * @param hist     [{ session, entry }] plus récent d'abord
 * @param settings réglages (goal…)
 * @returns { weight, reps[], rir, kind, msg, why, refs[] }
 */
/**
 * Historique prêt pour les calculs :
 * - `off` : poids du corps ajouté aux charges (exercices lestés : on calcule sur la charge totale) ;
 * - `bias` : biais personnel de RIR mesuré par calibration (+ = la personne sous-estime ses reps
 *   en réserve), ajouté aux RIR notés. Une série à l'échec reste à 0.
 */
export function adjust(hist: HistItem[], off: number, bias = 0): HistItem[] {
  if (!off && !bias) return hist;
  return hist.map((h) => ({ ...h, entry: { ...h.entry, sets: h.entry.sets.map((s) => adjustSet(s, off, bias)) } }));
}
export const adjustSet = <S extends SetLog>(s: S, off: number, bias = 0): S =>
  ({ ...s, weight: s.weight + off, ...(bias && isNum(s.rir) && !s.fail ? { rir: Math.max(0, s.rir + bias) } : {}) });

/**
 * Pour les exercices lestés, `off` = poids du corps × part déplacée : tous les calculs
 * se font sur la charge totale (poids du corps + lest), puis on renvoie le lest.
 */
export function scienceTarget(ex: Exercise, hist: HistItem[], settings: Pick<Settings, 'goal'>, off = 0, bias = 0): Target {
  const t = scienceCore(ex, adjust(hist, off, bias), settings, off);
  return { ...t, weight: Math.max(0, Math.round((t.weight - off) * 100) / 100) };
}

/** Séries prévues lors d'une séance passée (le nombre de séries a pu changer depuis). */
export function setsPlanned(ex: Pick<Exercise, 'sets' | 'setsChange'>, date: number | undefined): number {
  const n = Math.max(1, ex.sets | 0);
  const c = ex.setsChange;
  return c && isNum(date) && date < c.at ? Math.max(1, Math.min(n, c.before)) : n;
}

export function scienceCore(ex: Exercise, hist: HistItem[], settings: Pick<Settings, 'goal'>, off: number): Target {
  const n = Math.max(1, ex.sets | 0);
  const q = targetRir(ex, settings);
  const step = ex.increment > 0 ? ex.increment : 0;
  const R = (x: number) => Math.max(off, off + sci.round(x - off, step || 2.5));
  const kg = (x: number) => (off ? `${sci.fmt(Math.max(0, x - off))} kg de lest` : `${sci.fmt(x)} kg`);
  const rmNote = off ? ', poids du corps compris' : '';
  const fill = (r: number): number[] => Array(n).fill(r);
  const base = { rir: q };

  if (!hist.length) {
    return { ...base, weight: (ex.startWeight || 0) + off, reps: fill(ex.repMin), kind: 'start',
      msg: `Première séance : choisis une charge qui te laisse ~${q} rep${q > 1 ? 's' : ''} en réserve à ${ex.repMin} reps.`,
      why: `Le RIR (répétitions en réserve) que tu notes après chaque série permet à l'app de calibrer ta charge dès la séance suivante. Viser ${q} RIR donne un stimulus efficace sans accumuler une fatigue inutile.`,
      refs: ['zourdos2016', 'helms2016', 'refalo2023'] };
  }

  const last = hist[0].entry;
  const { w, reps, reported, avgRir, allTop, failed, hard } = judge(last, ex, setsPlanned(ex, hist[0].session?.date), q);
  // Reps faites à la série i la dernière fois ; une série ajoutée depuis reprend celles de la dernière série faite
  const did = (i: number): number => reps[i] ?? reps[reps.length - 1] ?? ex.repMin;
  // Au-delà de 12 reps, le RIR estimé est moins fiable (Halperin 2022, Russo 2025) : il faut plus d'écart pour conclure
  const easyGap = sci.mean(reps) > 12 ? 3 : 2;
  const rirTxt = reported ? `RIR moyen ${sci.fmt(Math.round(avgRir * 10) / 10)}` : 'RIR non noté';

  // Poids du corps / pas d'incrément : progression par reps uniquement
  if (!(w > 0) || !step) {
    if (allTop && avgRir >= q - 0.5) {
      return { ...base, weight: w, reps: fill(ex.repMax), kind: 'max',
        msg: `Haut de fourchette atteint (${rirTxt}) : ajoute du lest ou monte la fourchette de reps.`,
        why: 'Au poids du corps, la surcharge progressive passe par plus de reps jusqu\'au haut de la fourchette, puis par du lest ou une variante plus dure.',
        refs: ['schoenfeld2017load'] };
    }
    const add = reported && avgRir >= q + easyGap ? 2 : 1;
    return { ...base, weight: w, reps: Array.from({ length: n }, (_, i) => Math.min(ex.repMax, did(i) + (failed ? 0 : add))),
      kind: failed ? 'retry' : 'reps',
      msg: failed ? 'Pas encore le bas de la fourchette partout : on consolide.' : `+${add} rep${add > 1 ? 's' : ''} par série (${rirTxt}).`,
      why: 'Progression par répétitions : chaque rep supplémentaire à effort égal traduit un gain de force.',
      refs: ['helms2016'] };
  }

  const K = repsK(ex);
  const est = smoothedE1(hist, q, K);
  const lastE1 = entryE1(last, q, K);

  // 0. Fourchette changée récemment (relance après plateau) : charge recalculée depuis le 1RM, sans repartir de zéro
  if (ex.rangeChangedAt && hist[0].session && hist[0].session.date < ex.rangeChangedAt && step && w > 0) {
    const nw = R(sci.loadFor(est, ex.repMin, q, K));
    return { ...base, weight: nw, reps: fill(ex.repMin), kind: 'reset',
      msg: `Nouvelle fourchette ${ex.repMin}–${ex.repMax} : ${kg(nw)} × ${ex.repMin}, calculé depuis ton 1RM estimé.`,
      why: `La fourchette de reps ou l'effort visé ont changé (réglage, ou relance après un plateau) : la force acquise est conservée. La charge est déduite de ton 1RM estimé (${sci.fmt(Math.round(est))} kg${rmNote}) pour ${ex.repMin} reps à ~${q} RIR : pas besoin de recommencer à zéro.`,
      refs: ['schoenfeld2017load', 'kassiano2022'] };
  }

  // 1. Trop facile : loin de l'échec → charge recalculée sur le 1RM estimé
  if (!failed && reported && avgRir >= q + easyGap) {
    const r = allTop ? ex.repMin : sci.clamp(Math.round(sci.mean(reps)), ex.repMin, ex.repMax);
    let nw = R(sci.loadFor(lastE1, r, q, K));
    nw = Math.max(w + step, Math.min(nw, R(w * 1.1)));
    return { ...base, weight: nw, reps: fill(r), kind: 'up',
      msg: `Trop facile (${rirTxt} pour ${q} visé) → ${kg(nw)} × ${r}.`,
      why: `Tes séries ont fini loin de l'échec. Les études montrent que les séries efficaces finissent à environ 0–3 reps de l'échec. La nouvelle charge est calculée depuis ton 1RM estimé (${sci.fmt(Math.round(lastE1))} kg${rmNote}, en comptant les reps en réserve) pour ${r} reps à ${q} RIR, avec une hausse plafonnée à +10 %.`,
      refs: ['refalo2023', 'robinson2024', 'epley1985', ...(easyGap > 2 ? ['halperin2022'] : [])] };
  }

  // 2. Haut de fourchette atteint à l'effort visé → charge recalculée (pas un incrément fixe)
  if (allTop && avgRir >= q - 0.5) {
    let nw = R(sci.loadFor(est, ex.repMin, q, K));
    nw = Math.max(w + step, Math.min(nw, Math.max(w + step, R(w * 1.1))));
    return { ...base, weight: nw, reps: fill(ex.repMin), kind: 'up',
      msg: `${ex.repMax} reps partout (${rirTxt}) → ${kg(nw)} × ${ex.repMin}.`,
      why: `Double progression : tu as atteint le haut de la fourchette, on monte la charge et on repart à ${ex.repMin} reps. Plutôt qu'un incrément fixe, la charge est calculée pour que ${ex.repMin} reps te laissent ~${q} RIR, à partir de ton 1RM estimé lissé sur tes 3 dernières séances (${sci.fmt(Math.round(est))} kg${rmNote}).`,
      refs: ['helms2016', 'epley1985'] };
  }

  // 2 bis. Haut de fourchette atteint mais plus dur que prévu → on consolide avant de monter
  if (allTop) {
    return { ...base, weight: w, reps: fill(ex.repMax), kind: 'retry',
      msg: `${ex.repMax} reps partout mais plus dur que prévu (${rirTxt} pour ${q} visé) → même charge, on consolide.`,
      why: `Tu as atteint le haut de la fourchette, mais avec moins de reps en réserve que la cible. Monter maintenant te ferait travailler trop près de l'échec. Quand ${ex.repMax} reps passeront à ~${q} RIR, la charge augmentera.`,
      refs: ['helms2016', 'robinson2024'] };
  }

  // 3. Trop dur : reps manquées ou effort au-delà de la cible
  if (hard) {
    let struggles = 0;
    for (const h of hist) {
      const v = judge(h.entry, ex, setsPlanned(ex, h.session?.date), q);
      if (v.w !== w || !v.hard) break;
      struggles++;
    }
    const fitted = R(sci.loadFor(est, ex.repMin, q, K));
    if (struggles >= 2 || fitted <= w - 2 * step) {
      let nw = Math.min(fitted, w - step);
      nw = Math.max(nw, R(w * 0.85));
      return { ...base, weight: nw, reps: fill(ex.repMin), kind: 'down',
        msg: `${struggles >= 2 ? `${struggles} séances difficiles` : 'Charge trop lourde'} à ${kg(w)} → ${kg(nw)} pour repartir.`,
        why: `Rester bloqué sur une charge trop lourde fait accumuler les séries à l'échec : plus de fatigue, sans gain de force supplémentaire. La charge est recalée sur ton niveau réel estimé (${sci.fmt(Math.round(est))} kg de 1RM${rmNote}) pour que ${ex.repMin} reps te laissent ~${q} RIR.`,
        refs: ['robinson2024', 'helms2016'] };
    }
    return { ...base, weight: w,
      reps: Array.from({ length: n }, (_, i) => sci.clamp(did(i), ex.repMin, ex.repMax)),
      kind: 'retry',
      msg: `Séance dure (${failed ? 'reps sous la fourchette' : rirTxt}) → même charge, on consolide.`,
      why: 'Une mauvaise séance isolée est souvent liée à la forme du jour (sommeil, stress). On garde la charge ; si ça se répète, l\'app la baissera.',
      refs: ['helms2016'] };
  }

  // 4. Dans la fourchette, effort conforme → +reps à charge constante
  const add = reported && avgRir >= q + easyGap - 1 ? 2 : 1;
  return { ...base, weight: w, reps: Array.from({ length: n }, (_, i) => Math.min(ex.repMax, did(i) + add)),
    kind: 'reps',
    msg: `Même charge, +${add} rep${add > 1 ? 's' : ''} par série (${rirTxt}).`,
    why: `Surcharge progressive par les répétitions : à charge égale, faire plus de reps au même RIR, c'est être plus fort. Arrivé à ${ex.repMax} reps partout, la charge sera recalculée à la hausse.${add > 1 ? ' Tu avais de la marge (RIR au-dessus de la cible) : +2 reps.' : ''}`,
    refs: ['helms2016', 'zourdos2016'] };
}

/** Ajustement en direct après une série : renvoie une suggestion de charge pour les séries suivantes, ou null. */
export function liveAdjust(ex: Exercise | null | undefined, set: SetLog & { rir?: number | null }, targetReps: number, settings: Pick<Settings, 'goal'>, off = 0, bias = 0): { weight: number; msg: string } | null {
  if (!ex || set.fail || !isNum(set.rir) || !(ex.increment > 0)) return null;
  // Seuils sur le RIR tel que noté ; le 1RM, lui, utilise le RIR corrigé du biais de calibration
  const noted = set.rir;
  const W = set.weight + off;
  if (!(W > 0)) return null;
  const q = targetRir(ex, settings);
  const step = ex.increment;
  const R = (x: number) => Math.max(off, off + sci.round(x - off, step));
  const kg = (x: number) => (off ? `${sci.fmt(x - off)} kg de lest` : `${sci.fmt(x)} kg`);
  const K = repsK(ex);
  const e1 = sci.e1rm(W, set.reps, setRir(adjustSet(set, 0, bias), q), K);
  const fit = R(sci.loadFor(e1, targetReps, q, K));
  if (noted >= q + (set.reps > 12 ? 3 : 2) && set.reps >= targetReps) {
    const nw = Math.max(W + step, Math.min(fit, R(W * 1.1)));
    return { weight: nw - off, msg: `Série facile (RIR ${noted}) : passe à ${kg(nw)} pour les séries suivantes.` };
  }
  if (set.reps < (ex.repMin || 1) || (noted === 0 && set.reps < targetReps - 1)) {
    const nw = Math.min(W - step, Math.max(fit, R(W * 0.85)));
    if (nw - off >= 0 && nw < W) return { weight: nw - off, msg: `Série trop dure : ${off && nw - off === 0 ? 'retire le lest' : `baisse à ${kg(nw)}`} pour rester dans la fourchette.` };
  }
  return null;
}

/* ---------- Analyse du volume et du programme ---------- */

/** Séries hebdomadaires par muscle (principal = 1, secondaire = 0,5). Séries "dures" seulement (RIR ≤ 4 ou non noté). */
export function volumeByMuscle(entries: { name: string; exId?: string; sets: SetLog[] }[], exLookup: (e: { name: string; exId?: string }) => ExLike | null | undefined): Record<MuscleId, number> {
  const out = zeroMuscles();
  for (const e of entries) {
    const ex = exLookup(e);
    const muscles = ex ? exerciseMuscles(ex) : (inferExercise(e.name)?.muscles || []);
    const hard = e.sets.filter((s) => !isNum(s.rir) || s.rir <= 4).length;
    muscles.forEach((m, i) => { if (m in out) out[m] += hard * (i === 0 ? 1 : 0.5); });
  }
  return out;
}

/** Volume et fréquence prévus par le programme, ramenés à une semaine. */
export function plannedVolume(program: Pick<Program, 'days'>, daysPerWeek: number): { vol: Record<MuscleId, number>; freq: Record<MuscleId, number> } {
  const days = program.days.filter((d) => d.exercises.length);
  const vol = zeroMuscles();
  const freq = zeroMuscles();
  if (!days.length) return { vol, freq };
  const scale = daysPerWeek / days.length;
  for (const d of days) {
    const hit = new Set<MuscleId>();
    for (const ex of d.exercises) {
      exerciseMuscles(ex).forEach((m, i) => {
        if (!(m in vol)) return;
        vol[m] += (ex.sets || 0) * (i === 0 ? 1 : 0.5) * scale;
        if (i === 0 || ex.sets >= 3) hit.add(m);
      });
    }
    hit.forEach((m) => { freq[m] += scale; });
  }
  return { vol, freq };
}

/**
 * Cibles de volume hebdomadaire (séries dures / muscle) :
 * - efficient : meilleur rapport gain / temps / fatigue (rendements décroissants — Iversen 2021, Pelland 2024)
 * - optimal   : plus de croissance absolue (Schoenfeld 2017 ; ~+0,37 % par série hebdo ajoutée)
 * - high      : pour pratiquants avancés qui récupèrent bien ; au-delà, gains marginaux
 */
export const VOLUME_TARGETS: Record<VolumeTarget, { min: number; max: number; warn: number; label: string; range: string }> = {
  efficient: { min: 5, max: 10, warn: 4, label: 'Efficace', range: '5–10' },
  optimal: { min: 10, max: 20, warn: 8, label: 'Optimale', range: '10–20' },
  high: { min: 15, max: 24, warn: 12, label: 'Élevée', range: '15–24' },
};
export const volTarget = (settings?: { volumeTarget?: VolumeTarget }) => VOLUME_TARGETS[settings?.volumeTarget || 'optimal'] || VOLUME_TARGETS.optimal;

export function volumeZone(v: number, settings?: { volumeTarget?: VolumeTarget }): 'none' | 'low' | 'min' | 'good' | 'high' {
  const T = volTarget(settings);
  if (v < 0.5) return 'none';
  if (v < T.warn) return 'low';
  if (v < T.min) return 'min';
  if (v <= T.max) return 'good';
  return 'high';
}

/** Recommandations sur le programme. */
export function analyzeProgram(program: Pick<Program, 'days'>, settings: { daysPerWeek?: number; goal?: string; volumeTarget?: VolumeTarget }): { tips: Note[]; vol: Record<MuscleId, number>; freq: Record<MuscleId, number> } {
  const tips: Note[] = [];
  const { vol, freq } = plannedVolume(program, settings.daysPerWeek || 3);
  const name = (m: MuscleId) => MUSCLES[m];
  const r1 = (x: number) => sci.fmt(Math.round(x * 10) / 10);

  const T = volTarget(settings);
  const low = MAJOR_MUSCLES.filter((m) => vol[m] < T.min);
  if (low.length) {
    tips.push({ level: low.some((m) => vol[m] < T.warn) ? 'warn' : 'info', text: `Sous ta cible de volume ${T.label.toLowerCase()} (${T.range} séries dures/semaine) : ${low.map((m) => `${name(m)} ${r1(vol[m])}`).join(' · ')}.${settings.volumeTarget === 'efficient' ? ' Même en visant l\'efficacité, ~5 séries par muscle restent un minimum utile.' : ' Ajoute des séries ou un exercice pour ces muscles.'}`, refs: settings.volumeTarget === 'efficient' ? ['iversen2021', 'pelland2024'] : ['schoenfeld2017vol', 'bazvalle2022', 'pelland2024'] });
  }
  for (const m of MAJOR_MUSCLES) {
    const v = vol[m];
    if (v < T.min) continue;
    if (v > T.max + 2) {
      tips.push({ level: 'info', text: `${name(m)} : ${r1(v)} séries/semaine, au-dessus de ta cible (${T.range}). Chaque série en plus rapporte de moins en moins alors que la fatigue continue de monter.`, refs: ['pelland2024'] });
    } else if (freq[m] < 1.5) {
      tips.push({ level: 'info', text: `${name(m)} : volume correct, mais travaillé ~${r1(freq[m])}×/semaine. Le répartir sur 2 séances améliore la qualité des séries.`, refs: ['schoenfeld2016freq', 'pelland2024'] });
    }
  }

  const strengthFreqDone = new Set<string>();
  for (const d of program.days) {
    const eff = effectiveRests(d.exercises);
    d.exercises.forEach((ex, xi) => {
      const rest = eff[xi];
      const inSuperset = ex.superset || (xi > 0 && d.exercises[xi - 1].superset);
      if (settings.goal === 'strength' && exerciseType(ex) === 'compound' && inSuperset) {
        tips.push({ level: 'info', text: `${ex.name} (${d.name}) : en superset. En objectif force, les polyarticulaires lourds progressent un peu mieux en séries classiques ; garde les supersets pour l'isolation.`, refs: ['iversen2024', 'zhang2025superset'] });
      }
      if (settings.goal === 'strength' && exerciseType(ex) === 'compound' && d.exercises.slice(0, xi).some((x) => exerciseType(x) === 'isolation')) {
        tips.push({ level: 'info', text: `${ex.name} (${d.name}) : placé après de l'isolation. La force progresse le plus sur les exercices faits en premier : commence par tes polyarticulaires.`, refs: ['nunes2021'] });
      }
      if (exerciseType(ex) === 'isolation' && !inSuperset && rest < 60) {
        tips.push({ level: 'info', text: `${ex.name} (${d.name}) : ${fmtRest(rest)} de repos. Au-delà d'environ 60–90 s, le gain musculaire est un peu meilleur ; en dessous, les séries suivantes perdent des reps.`, refs: ['singer2024', 'grgic2017rest'] });
      }
      if (exerciseType(ex) === 'compound' && rest < 120) {
        tips.push({ level: 'warn', text: `${ex.name || 'Exercice'} (${d.name}) : ${inSuperset ? `~${fmtRest(rest)} entre deux séries en comptant le superset` : `${fmtRest(rest)} de repos`}. Sur un polyarticulaire, 2–3 min préservent la performance des séries suivantes.`, refs: ['schoenfeld2016rest', 'singer2024'] });
      }
      if (settings.goal === 'strength' && exerciseType(ex) === 'compound' && ex.name && !strengthFreqDone.has(ex.name)) {
        strengthFreqDone.add(ex.name);
        const times = program.days.filter((dd) => dd.exercises.some((x) => x.name === ex.name)).length;
        const perWeek = program.days.length ? times * (settings.daysPerWeek || 3) / program.days.length : 0;
        // Soulevé de terre classique : 1×/semaine suffit (le plus fatigant, et le squat et le roumain le travaillent aussi)
        const minFreq = /^soulevé de terre$/i.test(ex.name.trim()) ? 1 : 1.5;
        if (perWeek < minFreq) tips.push({ level: 'info', text: `${ex.name} : ~${r1(perWeek)}×/semaine. En objectif force, refaire ce mouvement au moins ${minFreq < 1.5 ? '1 fois' : '2 fois'} par semaine fait davantage progresser dessus (la fréquence compte surtout pour la force).`, refs: ['pelland2024', 'grgic2018'] });
      }
      if (settings.goal === 'strength' && exerciseType(ex) === 'compound' && ex.repMax > 8) {
        tips.push({ level: 'info', text: `${ex.name} : objectif force, mais fourchette ${ex.repMin}–${ex.repMax}. Les charges lourdes (≤ 6–8 reps) développent davantage la force maximale.`, refs: ['schoenfeld2017load', 'lopez2021', 'currier2023'] });
      }
      if (ex.repMin < 3 || ex.repMax > 30) {
        tips.push({ level: 'info', text: `${ex.name} : fourchette ${ex.repMin}–${ex.repMax}. Pour l'hypertrophie, de ~6 à 30 reps fonctionnent si on finit proche de l'échec.`, refs: ['schoenfeld2017load', 'lopez2021', 'refalo2023'] });
      }
    });
    const min = estimateMinutes(d.exercises);
    if (min > 85) {
      const hasSuperset = d.exercises.some((e) => e.superset);
      tips.push({ level: 'info', text: `${d.name} : environ ${min} min estimées.${hasSuperset ? '' : ' Associer des exercices d\'isolation en superset (ex. biceps/triceps) fait gagner du temps sans réduire le volume.'}`, refs: hasSuperset ? [] : ['weakley2017'] });
    }
  }
  if (!tips.length) tips.push({ level: 'good', text: 'Programme équilibré : volume, fréquence et repos dans les fourchettes recommandées.', refs: ['schoenfeld2017vol', 'schoenfeld2016rest'] });
  return { tips, vol, freq };
}

export const fmtRest = (s: number): string => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : `${s} s`);

/* ---------- Temps limité ---------- */

/**
 * Réduit le nombre de séries pour tenir dans un budget de temps.
 * Priorité : on garde l'intensité et les polyarticulaires ; on retire d'abord
 * les séries d'isolation, puis on ramène les polyarticulaires à 2 séries.
 * @returns { sets: number[], removed, minutes }
 */
export function fitToTime(exs: Partial<Exercise>[], budgetMin: number, fallback?: number, factor = 1,
  keep: (ex: Partial<Exercise>) => boolean = () => false): { sets: number[]; removed: number; minutes: number } {
  const sets = exs.map((ex) => Math.max(1, (ex.sets || 0) | 0));
  const est = () => estimateMinutes(exs, fallback, (_, i) => sets[i]) * factor;
  let removed = 0;
  const floorOf = (ex: Partial<Exercise>) => (exerciseType(ex) === 'compound' ? 2 : 1);
  // `keep` : exercices à préserver (muscles prioritaires) — on retire d'abord ailleurs
  const pass = (type: ExType, kept: boolean) => {
    while (est() > budgetMin) {
      let best = -1;
      exs.forEach((ex, i) => {
        if (exerciseType(ex) !== type || keep(ex) !== kept || sets[i] <= floorOf(ex)) return;
        if (best < 0 || sets[i] > sets[best] || (sets[i] === sets[best] && i > best)) best = i;
      });
      if (best < 0) return;
      sets[best]--; removed++;
    }
  };
  pass('isolation', false);
  pass('compound', false);
  pass('isolation', true);
  pass('compound', true);
  return { sets, removed, minutes: Math.round(est()) };
}

/* ---------- Objectifs : projection ---------- */

/** Régression linéaire du 1RM estimé sur les 8 dernières semaines → date estimée d'atteinte. */
export function projectGoal(points: { t: number; v: number }[], target: number, now = Date.now()): { current: number; reached?: boolean; notEnough?: boolean; stalled?: boolean; eta?: number; days?: number; slopePerWeek?: number } {
  const pts = points.filter((p) => p.t >= now - 56 * 86400000 && p.v > 0);
  const current = points.length ? Math.max(...points.slice(-3).map((p) => p.v)) : 0;
  if (current >= target) return { current, reached: true };
  if (pts.length < 3 || pts[pts.length - 1].t - pts[0].t < 10 * 86400000) return { current, notEnough: true };
  const mx = sci.mean(pts.map((p) => p.t));
  const my = sci.mean(pts.map((p) => p.v));
  const num = pts.reduce((a, p) => a + (p.t - mx) * (p.v - my), 0);
  const den = pts.reduce((a, p) => a + (p.t - mx) ** 2, 0);
  const slopePerDay = den ? (num / den) * 86400000 : 0;
  if (slopePerDay <= 0.005) return { current, stalled: true, slopePerWeek: slopePerDay * 7 };
  const days = (target - current) / slopePerDay;
  return { current, eta: now + days * 86400000, days, slopePerWeek: slopePerDay * 7 };
}

/* ---------- Fatigue, plateau, décharge ---------- */

/** Tendance d'un exercice : 'up' | 'flat' | 'down' | null, et semaines de plateau. */
export function exerciseTrend(hist: HistItem[], q: number): Trend | null {
  if (hist.length < 3) return null;
  const vals = hist.map((h) => ({ t: h.session.date, v: entryE1(h.entry, q) })).filter((x) => x.v > 0);
  if (vals.length < 3) return null;
  const latest = vals[0].v;
  const prevBest = Math.max(...vals.slice(1, 4).map((x) => x.v));
  const down = latest < prevBest * 0.95 && vals[1].v < Math.max(...vals.slice(2, 5).map((x) => x.v), 0) * 0.97;
  // Plateau : aucun record de 1RM estimé depuis ≥ 3 semaines et ≥ 4 séances
  let lastBestIdx = 0;
  const allBest = Math.max(...vals.map((x) => x.v));
  for (let i = vals.length - 1; i >= 0; i--) if (vals[i].v >= allBest * 0.999) lastBestIdx = i;
  const weeks = (vals[0].t - vals[lastBestIdx].t) / (7 * 86400000);
  const plateau = lastBestIdx >= 3 && weeks >= 3;
  return { trend: down ? 'down' : latest > prevBest * 1.005 ? 'up' : 'flat', plateauWeeks: plateau ? Math.floor(weeks) : 0 };
}

/**
 * Faut-il une décharge ? Basé sur la performance (pas un calendrier fixe).
 * @returns null | { reason, refs }
 */
export function deloadAdvice(trends: (Trend | null)[], weeksSinceDeload: number): { reason: string; refs: string[] } | null {
  const known = trends.filter((t): t is Trend => !!t);
  if (known.length < 2) return null;
  const down = known.filter((t) => t.trend === 'down').length;
  const plateaus = known.filter((t) => t.plateauWeeks > 0).length;
  if (down >= 2 && down / known.length >= 0.3) {
    return { reason: `Ta performance baisse sur ${down} exercices : c'est le signe d'une fatigue accumulée.`, refs: ['bell2023'] };
  }
  if (weeksSinceDeload >= 6 && (down + plateaus) / known.length >= 0.5) {
    return { reason: `${weeksSinceDeload} semaines sans décharge, et la moitié de tes exercices stagnent ou reculent.`, refs: ['bell2023'] };
  }
  return null;
}
