# Carte des preuves : chaque règle de l'app et ses études

Ce document relie chaque décision automatique de Muscu Log aux études qui la justifient.

**Niveau de preuve**
- ★★★ : méta-analyse ou méta-analyse en réseau
- ★★ : essai randomisé, ou revue systématique sans méta-analyse
- ★ : étude isolée, consensus d'experts ou prépublication

**Statut**
- ✅ appliqué
- ⏳ à faire
- ⚠️ preuve faible ou contradictoire (l'app reste prudente)

Les clés entre crochets renvoient à `REFS` dans `src/engine/science.ts`. Elles sont visibles dans l'app, dans « Comment l'app décide ».

## 1. Effort : jusqu'où aller dans la série

| Règle de l'app | Preuves | Niveau | Statut |
|---|---|---|---|
| Cible 1–2 RIR (isolation 1, polyarticulaires 2, 3 en objectif force) | L'hypertrophie augmente en se rapprochant de l'échec ; la force ne dépend pas de la proximité de l'échec [robinson2024, refalo2023]. L'échec et 1–2 RIR donnent la même hypertrophie chez des pratiquants entraînés [refalo2024]. Pas de différence globale échec / non-échec [grgic2022]. | ★★★ | ✅ |
| Jamais d'échec planifié sur les polyarticulaires | L'échec génère nettement plus de fatigue [vieira2021], sans gain de force [robinson2024]. | ★★★ | ✅ |
| Dernière série à l'échec possible, comptée comme volontaire | Léger avantage hypertrophique de l'échec chez les entraînés (ES 0,15) [grgic2022]. | ★★★ | ✅ |

## 2. Mesurer l'effort : fiabilité du RIR

| Règle de l'app | Preuves | Niveau | Statut |
|---|---|---|---|
| Le RIR noté pilote la charge | L'échelle RIR est valide [zourdos2016, helms2016]. Les charges guidées par le RIR donnent des gains au moins équivalents aux pourcentages [helms2018]. | ★★ | ✅ |
| Correction du biais personnel (calibration à l'échec) | On sous-estime en moyenne d'environ 1 rep ce qui reste, avec une forte variabilité [halperin2022]. | ★★★ | ✅ |
| Au-delà de 12 reps, +3 RIR requis pour juger « trop facile » (au lieu de +2) | L'erreur augmente avec le nombre de reps et loin de l'échec [halperin2022, russo2025]. Le nombre de reps prédit l'erreur, pas l'ancienneté [zourdos2021]. | ★★★ | ✅ |

## 3. Charge et estimation du 1RM

| Règle de l'app | Preuves | Niveau | Statut |
|---|---|---|---|
| 1RM estimé par Epley avec les reps en réserve, lissé sur 3 séances | Formule d'Epley [epley1985]. L'estimation est plus fiable avec ≤ 10 reps [reynolds2006]. | ★★ | ✅ |
| Constante d'Epley recalée : k = 35 (au lieu de 30), k = 48 à la presse à cuisses | ~5 reps à 90 % et ~15 à 70 % du 1RM en général ; développé couché ~4 / ~9 / ~14 reps à 90 / 80 / 70 % ; presse à cuisses ~9 / ~13 / ~19. Sexe, âge et niveau changent peu la relation (269 études, 7 289 personnes) [nuzzo2024, Sports Med 54(2):303–321]. Ajustement par moindres carrés sur ces points : k ≈ 35,6 (général), 33,6 (couché), 47,9 (presse). | ★★★ | ✅ |
| Formule dépendant du poids (Fitbod, 303 494 séries) | Plus cohérente en interne que les formules classiques, mais non validée contre de vrais 1RM. Prépublication non relue. | ★ | ⚠️ Non utilisée |
| Force : charges lourdes ; muscle : de 6 à 30 reps | L'hypertrophie ne dépend pas de la charge si on va près de l'échec ; la force est meilleure avec des charges lourdes [schoenfeld2017load, lopez2021]. Méta-analyse en réseau de 178 études : force maximale avec > 80 % du 1RM et plusieurs séries ; toutes les prescriptions se valent à peu près pour le muscle [currier2023]. | ★★★ | ✅ |

## 4. Progression

| Règle de l'app | Preuves | Niveau | Statut |
|---|---|---|---|
| Double progression : des reps, puis de la charge (recalculée depuis le 1RM) | Progresser en reps ou en charge donne des adaptations similaires [plotkin2022]. | ★★ | ✅ |
| Ajustement en direct (autorégulation) | Gains de force similaires [hickmott2022] ou supérieurs [Zhang et al. 2021] à une charge fixe. | ★★★ | ✅ |
| −1 rep tolérée sur les séries après la première | À charge égale, les reps baissent dès la 2e série avec 1 min de repos, dès la 3e avec 3–5 min [senna2011]. | ★★ | ✅ |
| Plateau (≥ 3 semaines sans record) → nouvelle fourchette, puis variante | Une variation systématique aide ; une variation aléatoire ou excessive nuit [kassiano2022]. | ★★ | ✅ (seuil de 3 semaines non étudié : règle pratique) |

## 5. Volume et fréquence

| Règle de l'app | Preuves | Niveau | Statut |
|---|---|---|---|
| Cibles de 5–10, 10–20 ou 15–24 séries par muscle et par semaine | Dose-réponse avec des rendements décroissants [schoenfeld2017vol, pelland2024]. Repère de 12–20 séries chez les entraînés [bazvalle2022]. Version « efficace » : minimum utile [iversen2021]. | ★★★ | ✅ |
| Série secondaire comptée ½ | Méthode « fractionnelle », la mieux soutenue par les données [pelland2024]. | ★★★ | ✅ |
| Au plus ~11 séries (fractionnelles) par muscle et par séance ; au-delà, le générateur répartit sur d'autres séances | Rendements décroissants par séance au-delà de ~11 séries pour l'hypertrophie, ~2 séries directes pour la force [remmert2025]. Prépublication, peu de données à très haut volume. | ★ | ✅ (plafond prudent) |
| Au moins 2 fois par semaine par muscle | À volume égal, la fréquence change peu l'hypertrophie [schoenfeld2019freq] (2×/semaine meilleur qu'1× dans l'analyse de 2016 [schoenfeld2016freq]). | ★★★ | ✅ (conseil, pas une obligation) |
| Objectif force : chaque mouvement principal au moins 2×/semaine | La fréquence n'a un effet net que sur la force [pelland2024, grgic2018]. | ★★★ | ✅ |

## 6. Organisation de la séance

| Règle de l'app | Preuves | Niveau | Statut |
|---|---|---|---|
| Repos : 2:30 sur les polyarticulaires, 1:30 sur l'isolation ; alerte en dessous de 2 min (polyarticulaires) et de 60 s (isolation) | Petit avantage au-delà de 60 s, plus rien au-delà de 90 s pour l'hypertrophie [singer2024, grgic2017rest]. Des repos plus longs préservent les reps [schoenfeld2016rest, senna2011]. | ★★★ | ✅ |
| Supersets réservés à l'isolation ; alerte sur un polyarticulaire en superset en objectif force | Supersets : résultats similaires en moins de temps, mais plus d'effort perçu [zhang2025superset, weakley2017]. Sur des polyarticulaires lourds, un peu moins de force maximale [iversen2024]. | ★★★ | ✅ |
| Polyarticulaires en premier (générateur) ; alerte en objectif force sinon | La force progresse le plus sur les exercices faits en premier ; pas d'effet sur l'hypertrophie [nunes2021]. | ★★★ | ✅ |
| Séance en temps limité : on garde la charge, on retire des séries | Un volume réduit d'environ un tiers suffit à conserver les acquis si l'intensité est maintenue [bickel2011, spiering2021]. Les drop sets font gagner du temps [coleman2022drop]. | ★★ | ✅ |
| Échauffement : barre (si lourd), ~50 % × 5, ~80 % × 2 | Un échauffement spécifique court améliore la vitesse des premières reps [ribeiro2021]. Les résultats sur les reps sont contradictoires. | ★★ | ⚠️ ✅ |
| Pas de tempo imposé | 0,5–8 s par rep : hypertrophie similaire ; plus de 10 s, moins bon [schoenfeld2015tempo]. | ★★★ | ✅ (texte) |

## 7. Choix des exercices

| Règle de l'app | Preuves | Niveau | Statut |
|---|---|---|---|
| Hypertrophie / forme : polyarticulaires stables d'abord (machines, poulies, appuis) ; pas de squat barre, soulevé de terre, rowing barre ni développé debout imposés | Machines et poids libres : hypertrophie similaire (13 études, 1 016 personnes) [haugen2023]. Choix pratique en plus : moins de technique, de charge sur la colonne et de fatigue, échec approché en sécurité. Les machines ne sont pas « supérieures », elles sont équivalentes et plus simples. | ★★★ | ✅ |
| Force : squat, développé couché, soulevé de terre à la barre ; soulevé de terre 1×/semaine, jamais après un squat lourd | La force progresse surtout sur l'outil entraîné [haugen2023] et sur le geste [grgic2018]. Fréquence d'1×/semaine pour le soulevé de terre : choix pratique (fatigue), sans étude directe. | ★★★ / ★ | ✅ |
| Force + muscle : barre sur squat, développé couché et mouvement de tête ; machines ailleurs | Même logique que les deux lignes précédentes [haugen2023]. | ★★★ | ✅ |
| Leg extension systématique (≥ 3 séances/sem.) | Le leg extension fait grossir le droit fémoral, le squat surtout les vastes [zabaleta2021]. | ★★ | ✅ |
| Ischios : leg curl (assis d'abord) + charnière de hanche | Le squat ne fait pas grossir les ischios [kubo2019]. Leg curl assis > allongé [maeo2021]. | ★★ | ✅ |
| Mollets debout uniquement | Jumeaux +9 à +12 % debout, +1 à +2 % assis ; soléaire similaire [kinoshita2023]. | ★★ | ✅ |
| Squat profond (au moins à la parallèle) | Plus de fessiers et d'adducteurs en descendant bas, quadriceps similaires [kubo2019]. | ★★ | ✅ (consigne) |
| Unilatéral et bilatéral interchangeables | Hypertrophie similaire ; force spécifique à la forme entraînée [kassiano2025]. | ★★★ | ✅ |
| Rotation des accessoires : la 1re apparition de la semaine prend le meilleur exercice, les suivantes les variantes | Variation réfléchie [kassiano2022]. | ★★ | ✅ |
| Muscle majeur sans exercice direct et sous sa cible (ex. fessiers en full body) : un exercice dédié est ajouté | Dose-réponse du volume [pelland2024]. | ★★★ | ✅ |
| Exercices en position étirée privilégiés (option du générateur) | Leg curl assis [maeo2021], extension triceps au-dessus de la tête [maeo2023]. Méta-analyses 2025 : léger avantage, effets faibles [lml2025]. Les partielles en position étirée valent l'amplitude complète [partials2025, wolf2023, pedrosa2022, kassiano2023]. | ★★ | ✅ (présenté comme « au moins aussi efficace ») |
| Hip thrust / squat équivalents pour les fessiers | [plotkin2023] | ★★ | ✅ |
| Pompes ≈ 64 % du poids du corps | [ebben2011] | ★★ | ✅ |

## 7 bis. Muscles comptés pour chaque exercice

Un exercice compte 1 série pour son muscle principal et ½ série pour chaque muscle secondaire [pelland2024]. Les muscles ne changent que sur une étude qui mesure la **croissance** (IRM, échographie). L'EMG mesure l'activité du muscle pendant l'effort et prédit mal sa croissance : le hip thrust active plus les fessiers que le squat, mais les fait grossir autant [plotkin2023].

| Famille | Muscles comptés | Preuves | Niveau |
|---|---|---|---|
| Squat, hack squat, fentes, squat bulgare | Quadriceps + fessiers, pas d'ischios | Squat : quadriceps, fessiers, adducteurs, aucune croissance des ischios [kubo2019, plotkin2023]. Fentes et squat bulgare : EMG seulement, profil proche du squat. | ★★ / ★ |
| Presse à cuisses | Quadriceps + fessiers | Fessiers et grand adducteur grossissent (IRM, Kinoshita et Maeo) ; vastes comme au leg extension. | ★★ |
| Leg extension | Quadriceps | Droit fémoral +13 % contre +1 % à la presse (IRM, Kinoshita et Maeo) [zabaleta2021]. | ★★ |
| Hip thrust, pont fessier | Fessiers seuls | Fessiers comme au squat, presque rien aux ischios ni aux moyen et petit fessiers [plotkin2023]. | ★★ |
| Soulevé de terre roumain, jambes tendues | Ischios + fessiers | Jambes tendues : ischios +7 % (échographie 3D, essai randomisé 2025). | ★★ |
| Soulevé de terre | Fessiers + ischios + haut du dos | Aucune étude de croissance trouvée. Trap bar : plus de quadriceps, moins d'ischios qu'à la barre droite (EMG, Camara 2016), d'où les quadriceps en plus. | ★ ⚠️ |
| Leg curl, nordic | Ischios | Assis > allongé [maeo2021]. | ★★ |
| Extension de hanche à 45° | Ischios + fessiers | EMG : fessiers et ischios plus actifs qu'au soulevé de terre roumain en haut du mouvement (J Sports Sci Med, 2021). | ★ |
| Mollets debout | Mollets | Jumeaux +9 à +12 % debout, +1 à +2 % assis [kinoshita2023]. | ★★ |
| Développé couché, pompes, dips | Pectoraux + triceps + épaules avant | Pectoraux, triceps et deltoïde antérieur grossissent au développé (IRM). Pompes ≈ développé couché léger (Kikuchi 2017). Dips : EMG seulement. | ★★ / ★ |
| Développé incliné | Pectoraux + épaules avant + triceps | EMG : l'inclinaison déplace l'effort vers le haut des pectoraux et l'épaule avant. | ★ |
| Écartés, pec deck | Pectoraux | Pas d'étude de croissance comparée trouvée. | ★ |
| Développé militaire | Épaules avant + triceps + latérales | Élévations latérales plus efficaces pour les latérales (EMG) ; aucune étude de croissance comparée. | ★ ⚠️ |
| Élévations latérales | Épaules latérales | Haltères et poulie : croissance similaire (Frontiers 2025). | ★★ |
| Oiseau, face pull | Épaules arrière + haut du dos | EMG seulement. | ★ |
| Tractions, tirage vertical | Dorsaux + biceps + haut du dos | Biceps : autant de croissance qu'avec des curls (Gentil 2015). | ★★ |
| Rowings | Haut du dos + dorsaux + épaules arrière + biceps ; prise serrée ou unilatéral : dorsaux d'abord | EMG : prise serrée plus de dorsaux, prise large plus de trapèzes. Aucune étude de croissance. | ★ ⚠️ |
| Curls | Biceps (fléchisseurs du coude) | Pupitre et incliné : croissance régionale différente, total similaire (2025). | ★★ |
| Extensions triceps | Triceps | Au-dessus de la tête > bras le long du corps [maeo2023]. | ★★ |
| Abdos | Abdos | EMG seulement ; relevé de jambes : fléchisseurs de hanche très sollicités. | ★ |

Testé puis non retenu : compter le haut du dos dans les élévations en Y (bas des trapèzes très actif à l'EMG, Ekstrom 2003). Preuve d'activité seulement, et le score du générateur baissait (93,5 → 93,2 %).

## 8. Fatigue, décharge, pauses

| Règle de l'app | Preuves | Niveau | Statut |
|---|---|---|---|
| Décharge déclenchée par la baisse de performance (pas par le calendrier), avec ½ séries, même charge et +2 RIR | Consensus d'experts [bell2023]. Garder l'intensité suffit à maintenir [bickel2011, spiering2021]. Une semaine d'arrêt complet fait perdre un peu de force, sans gain de muscle [coleman2024]. | ★ / ★★ | ✅ |
| Reprise : aucune baisse < 4 semaines, −8 % de 4 à 8 semaines, −15 % au-delà | Force maximale quasi intacte jusqu'à 28 jours [bosquet2013]. Pertes rattrapées en ~5 semaines après 10 semaines d'arrêt [halonen2024]. | ★★★ | ✅ |
| Cycles (blocs, ondulatoire) optionnels | Petit avantage pour la force, surtout en ondulatoire ; pas d'avantage net sur l'hypertrophie [williams2017, moesgaard2022]. | ★★★ | ✅ |

## 9. Profils

| Sujet | Preuves | Niveau | Ce que ça change |
|---|---|---|---|
| Femmes | Hypertrophie relative similaire ; plus de force relative gagnée sur le haut du corps [roberts2020]. | ★★★ | Mêmes algorithmes |
| Cardio en parallèle | Pas de frein sur la masse musculaire ni la force maximale ; la puissance peut en pâtir [schumann2022]. | ★★★ | Rien à adapter |
| Seniors | Force maximale vers 70–79 % du 1RM, 2–3 séries, 7–9 reps [borde2015]. | ★★★ | Proche des réglages par défaut ; pas de réglage d'âge pour l'instant |

## Pistes non retenues ou à creuser

- **Nuzzo 2024, autres exercices :** l'article ne sépare que le développé couché et la presse à cuisses. Les autres exercices utilisent le modèle général, comme le recommandent les auteurs.
- **Seuil de plateau (3 semaines) et facteurs de reprise intermédiaires :** il n'existe pas d'étude directe. Ce sont des règles pratiques, prudentes et recalibrées par le RIR noté.
- **Vitesse d'exécution (perte de vitesse) :** bien étudiée, mais demande un capteur.
- **Protéines, sommeil :** hors du périmètre des calculs de charge.
