/* Page explicative : les règles du mode science-based et leurs sources. */
import { Icon } from '../ui/Icon';
import { REFS } from '../engine/science';
import { Section } from '../ui/common';
import { go } from '../state/store';
import { refsLine } from '../state/format';

const SECTIONS: [string, string, string[]][] = [
  [
    "1. Mesurer l'effort : le RIR",
    "Après chaque série, note combien de répétitions tu aurais encore pu faire (Reps In Reserve). 0 = échec, 2 = il en restait deux. Cette échelle est fiable à environ 1 rep près, surtout près de l'échec et sous 12 reps (au-delà, l'app demande plus de marge avant de conclure qu'une série était trop facile), et c'est elle qui permet à l'app de savoir si une charge était trop facile ou trop dure.",
    [
      "zourdos2016",
      "helms2016",
      "halperin2022",
      "russo2025",
      "zourdos2021"
    ]
  ],
  [
    "2. S'arrêter près de l'échec, sans y aller à chaque série",
    "Pour l'hypertrophie, les séries efficaces finissent à environ 0–3 RIR. Aller systématiquement à l'échec n'apporte ni plus de force ni plus de muscle qu'1–2 RIR, et augmente la fatigue. Cibles par défaut : 2 RIR sur les polyarticulaires (3 en objectif force), 1 RIR sur l'isolation. Modifiables par exercice.",
    [
      "refalo2023",
      "robinson2024",
      "refalo2024",
      "grgic2022",
      "vieira2021"
    ]
  ],
  [
    "3. Une charge calculée, pas devinée",
    "L'app estime ton 1RM à chaque séance avec une formule d'Epley recalée sur la plus grande méta-analyse du sujet (269 études), en comptant les reps en réserve : charge × (1 + (reps + RIR) / 35), et / 48 à la presse à cuisses, où l'on fait nettement plus de reps au même % du 1RM. Elle lisse l'estimation sur tes 3 dernières séances pour éviter de réagir à une mauvaise journée, puis en déduit la charge qui te fera finir à ton RIR cible. Les hausses sont plafonnées à +10 % par séance. L'estimation est la plus fiable à partir de séries de 10 reps ou moins ; au-delà, le RIR noté sert surtout à corriger la suite.",
    [
      "epley1985",
      "helms2016",
      "reynolds2006",
      "nuzzo2024"
    ]
  ],
  [
    "4. Double progression autorégulée",
    "À charge égale, tu ajoutes des reps (+2 si tu avais de la marge). Progresser en reps ou en charge donne des résultats similaires : l'app combine les deux. Arrivé en haut de la fourchette, la charge monte de la quantité calculée. Perdre 1 rep sur les dernières séries est normal à charge égale (fatigue) et ne compte pas comme un échec. Si c'est trop dur deux fois de suite, la charge est recalée sur ton niveau réel au lieu de t'acharner.",
    [
      "helms2016",
      "senna2011",
      "plotkin2022"
    ]
  ],
  [
    "5. Ajustement pendant la séance",
    "Si ta première série est beaucoup plus facile (RIR ≥ cible + 2) ou beaucoup plus dure que prévu, l'app te propose immédiatement une nouvelle charge pour les séries suivantes. C'est l'autorégulation : tenir compte de ta forme du jour. Elle donne des gains de force au moins équivalents à des pourcentages fixes.",
    [
      "helms2016",
      "zourdos2016",
      "hickmott2022"
    ]
  ],
  [
    "6. Volume par muscle",
    "Le gain musculaire augmente avec le nombre de séries dures par semaine : au moins 10 séries par muscle donnent de meilleurs résultats, avec des rendements décroissants au-delà d'environ 20. L'app compte 1 série pour le muscle principal et ½ pour les secondaires (ex. triceps au développé couché).",
    [
      "schoenfeld2017vol",
      "pelland2024",
      "bazvalle2022",
      "currier2023"
    ]
  ],
  [
    "7. Fréquence",
    "À volume égal, la fréquence change peu le gain musculaire, mais travailler un muscle au moins 2 fois par semaine permet de répartir les séries et de garder des séries de meilleure qualité. Pour la force, la fréquence compte davantage. L'analyse du programme te le signale.",
    [
      "schoenfeld2016freq",
      "pelland2024",
      "schoenfeld2019freq"
    ]
  ],
  [
    "8. Repos entre séries et supersets",
    "2 à 3 minutes sur les polyarticulaires préservent la performance des séries suivantes, et donc le volume total. Par défaut : 2:30 sur les polyarticulaires, 1:30 sur l'isolation. Pour le muscle, l'avantage plafonne vers 90 s ; pour garder ses reps sur les gros mouvements, 2–3 min restent préférables. En superset, chaque exercice a son « repos après » : alterné (A → 1:15 → B → 1:15 → A) ou enchaîné (A → B → repos). L'app calcule le repos effectif entre deux séries du même exercice, qui est celui qui compte pour la performance, et gagne du temps sans réduire le volume. Les supersets donnent des résultats similaires en moins de temps ; en objectif force, l'app les réserve à l'isolation, car ils freinent un peu les gains sur les polyarticulaires lourds.",
    [
      "schoenfeld2016rest",
      "singer2024",
      "weakley2017",
      "grgic2017rest",
      "zhang2025superset",
      "iversen2024"
    ]
  ],
  [
    "9. Charges lourdes ou légères ?",
    "Pour la masse musculaire, de ~6 à 30 reps fonctionnent si l'on finit proche de l'échec. Pour la force maximale, les charges lourdes (≤ 6–8 reps, > 80 % du 1RM) sont supérieures. La plus grande méta-analyse en réseau (178 études) conclut que des programmes simples suffisent : ce qui compte, c'est la régularité et l'effort. Ton objectif (Muscle / Force) ajuste les cibles et l'analyse.",
    [
      "schoenfeld2017load",
      "lopez2021",
      "currier2023"
    ]
  ],
  [
    "10. Fatigue, plateaux et décharge",
    "Quand ta performance baisse sur plusieurs exercices, ou après 6 semaines ou plus avec beaucoup de stagnation, l'app propose une décharge : moitié des séries, même charge, 2 reps de plus en réserve. Garder la charge en réduisant le volume conserve les acquis ; arrêter complètement une semaine fait perdre un peu de force sans gain de muscle. Un exercice sans record depuis 3 semaines est signalé « Plateau ».",
    [
      "bell2023",
      "bickel2011",
      "coleman2024",
      "spiering2021"
    ]
  ],
  [
    "11. Séance en temps limité",
    "Pressé ? Choisis 30, 45, 60 ou 75 min. L'app garde l'intensité (les charges) et retire des séries en commençant par l'isolation, sans descendre sous 2 séries sur les polyarticulaires. Réduire temporairement le volume en gardant la charge suffit à conserver ses acquis : c'est l'intensité qui compte pour maintenir. Encore plus pressé ? Une série dégressive (drop set) sur la dernière série d'isolation donne des résultats similaires en moins de temps. La durée estimée se calibre sur la durée réelle de tes séances.",
    [
      "bickel2011",
      "spiering2021",
      "coleman2022drop"
    ]
  ],
  [
    "12. Bilan et objectifs",
    "Chaque semaine, l'app analyse ta régularité, ton volume par muscle, la justesse de ton effort (RIR réel comparé à la cible) et ta progression sur 4 semaines. Pour un objectif de force, elle projette une date d'atteinte à partir de la tendance de ton 1RM estimé sur 8 semaines.",
    [
      "schoenfeld2017vol",
      "refalo2023"
    ]
  ],
  [
    "13. Choix des exercices",
    "Pour le muscle, machines et poids libres font jeu égal (méta-analyse de 13 études). En hypertrophie, le générateur prend donc d'abord des exercices stables : machines, poulies, appuis (hack squat, chest press, tirage vertical, rowing appui poitrine). Ils demandent moins d'équilibre et de technique, fatiguent moins le dos et permettent d'aller près de l'échec en sécurité. En force, la progression est spécifique à l'outil : squat, développé couché et soulevé de terre restent à la barre. Le soulevé de terre revient une fois par semaine, jamais après un squat lourd. Le générateur complète ce que les polyarticulaires laissent de côté. Le leg extension développe le droit fémoral, que le squat fait peu grossir. Le leg curl (assis de préférence) et une charnière de hanche couvrent les ischios, que le squat ne développe pas. Les mollets se travaillent debout, nettement mieux qu'assis pour les jumeaux. Au-delà d'environ 11 séries par muscle dans une même séance, les gains plafonnent : le générateur répartit le volume au-delà. Unilatéral ou bilatéral, l'hypertrophie est la même.",
    [
      "haugen2023",
      "zabaleta2021",
      "kubo2019",
      "maeo2021",
      "kinoshita2023",
      "remmert2025",
      "kassiano2025"
    ]
  ],
  [
    "14. Fréquence par muscle et par mouvement",
    "Deux fréquences comptent. Par muscle, au moins 2 fois par semaine permet de répartir le volume. Par mouvement, la force est spécifique au geste : refaire le même squat ou le même développé couché plusieurs fois par semaine fait davantage progresser dessus, et donne à l'app plus de données pour ajuster tes charges. Le générateur garde donc par défaut un socle de mouvements identiques, placés en début de séance (là où la force progresse le plus), et ne fait varier que les accessoires : une variation réfléchie aide, une variation aléatoire nuit.",
    [
      "grgic2018",
      "schoenfeld2016freq",
      "kassiano2022",
      "nunes2021"
    ]
  ],
  [
    "15. Échec et calibration du RIR",
    "Aller à l'échec sur la dernière série est compatible avec l'app : cette série est comptée comme volontaire et ne fait pas baisser tes charges. Elle sert même à mesurer ton 1RM plus précisément. On se trompe tous un peu sur son RIR, surtout loin de l'échec. En estimant ton RIR puis en continuant jusqu'à l'échec, l'app mesure ton écart personnel et corrige tous ses calculs.",
    [
      "halperin2022",
      "robinson2024",
      "zourdos2021"
    ]
  ],
  [
    "16. Cycles d'entraînement (optionnel)",
    "Périodiser, c'est faire varier les fourchettes de reps et l'effort au fil des semaines. À volume égal, cela donne un léger avantage pour la force, surtout en ondulatoire chez les pratiquants entraînés, mais pas de différence nette pour la masse musculaire : c'est donc un choix, pas une obligation. Par blocs, l'app enchaîne volume (8–12 reps), force (4–6), pic (2–4, en objectif force) et décharge, avec un RIR qui baisse chaque semaine. En ondulatoire, chaque exercice alterne lourd, moyen et léger. À chaque changement de phase, la charge est recalculée depuis ton 1RM estimé ; ensuite, le RIR noté ajuste les charges, plutôt qu'un pourcentage figé.",
    [
      "williams2017",
      "moesgaard2022",
      "helms2018",
      "moesgaard2022"
    ]
  ],
  [
    "17. Exécution : amplitude, tempo, position étirée",
    "Pas besoin de tempo lent : de 0,5 à 8 s par répétition, le gain musculaire est similaire (au-delà de 10 s, c'est moins bon). Descends en contrôle et utilise toute l'amplitude utile. Les exercices qui chargent le muscle en position étirée (leg curl assis, extension triceps au-dessus de la tête, mollets avec pause en bas) donnent un léger avantage ; les partielles en position étirée sont au moins aussi efficaces que l'amplitude complète.",
    [
      "schoenfeld2015tempo",
      "maeo2021",
      "maeo2023",
      "wolf2023",
      "lml2025",
      "partials2025"
    ]
  ],
  [
    "18. Pour qui ?",
    "Les mêmes règles valent pour les femmes et les hommes : gains relatifs de muscle similaires, et souvent plus de force relative gagnée sur le haut du corps chez les femmes. Faire du cardio à côté ne freine ni la masse musculaire ni la force maximale. Chez les seniors, les meilleurs gains de force se font vers 7–9 reps à 70–79 % du 1RM, 2–3 séries : proche des réglages par défaut de l'app.",
    [
      "roberts2020",
      "schumann2022",
      "borde2015"
    ]
  ]
];

export function Science() {
  return (
    <>
      <button className="link" onClick={() => go('more')}><Icon name="chevron" size="xs" className="back-chev" /> Retour</button>
      <h1>Comment l'app décide</h1>
      <p className="muted">Chaque recommandation suit une règle tirée de la recherche en sciences du sport. Touche une règle pour la lire, avec ses sources.</p>
      {SECTIONS.map(([title, body, refs]) => (
        <Section key={title} id={`sci-${title}`} title={title.replace(/^\d+\.\s*/, '')} sub={`${refs.length} source${refs.length > 1 ? 's' : ''}`}>
          <p style={{ marginTop: 0 }}>{body}</p><div className="refs">{refsLine(refs)}</div>
        </Section>
      ))}
      <Section id="sci-refs" title="Toutes les références" sub={`${Object.keys(REFS).length} études`}>
        <ol className="ref-list">{Object.values(REFS).map((r) => <li key={r}>{r}</li>)}</ol>
      </Section>
      <p className="muted small">Ces règles sont des moyennes issues d'études ; écoute aussi tes sensations, et en cas de douleur, consulte un professionnel.</p>
    </>
  );
}
