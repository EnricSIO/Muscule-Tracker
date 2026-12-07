# Évaluation du générateur

25920 programmes générés (toutes les combinaisons de réglages), 20 critères, 71.7 s.

**Programmes sans aucun défaut : 93,5 %** (référence : 94,1 %)

| Critère | Réussite | Réf. | Cas concernés |
|---|---:|---:|---:|
| Bon nombre de séances, au moins 3 exercices chacune | 100,0 % | 100,0 % | 25920 |
| Chaque séance tient dans la durée choisie | 100,0 % | 100,0 % | 25920 |
| Aucun exercice en double dans une séance | 100,0 % | 100,0 % | 25920 |
| Uniquement du matériel disponible | 100,0 % | 100,0 % | 25920 |
| Aucun grand muscle délaissé, quadriceps et ischios travaillés en direct | 98,1 % ▼ | 98,2 % | 25920 |
| Pas de muscle sous la cible s'il reste du temps | 100,0 % | 100,0 % | 25920 |
| Tout muscle sous la cible est signalé à l'utilisateur | 100,0 % | 100,0 % | 25920 |
| Aucun muscle très au-delà de la cible | 99,9 % | 99,9 % | 25920 |
| Les muscles prioritaires reçoivent nettement plus | 96,4 % ▼ | 96,8 % | 19440 |
| Chaque grand muscle travaillé au moins 2 fois par semaine | 96,8 % ▼ | 97,1 % | 20736 |
| Au plus 11 séries par muscle et par séance | 100,0 % | 100,0 % | 25920 |
| Tirage au moins égal à 80 % de la poussée | 100,0 % | 100,0 % | 19440 |
| Pas deux exercices d'isolation pour un même muscle quand un seul suffit | 99,9 % | 99,9 % | 25920 |
| Full body (muscle ou forme) : les 3 mouvements principaux reviennent à chaque séance | 100,0 % | 100,0 % | 3456 |
| Supersets entre muscles non concurrents | 100,0 % | 100,0 % | 25920 |
| Aucun exercice lourd (≤ 6 reps) en superset | 100,0 % | 100,0 % | 25920 |
| Objectif force en salle : squat, développé couché et soulevé de terre, en reps basses | 100,0 % | 100,0 % | 2160 |
| Objectif muscle ou forme en salle : pas de barre lourde imposée | 100,0 % | 100,0 % | 4320 |
| Débutant : aucun exercice marqué « intermédiaire ou plus » | 100,0 % | 100,0 % | 8640 |
| Chaque exercice a une consigne d'exécution | 100,0 % | 100,0 % | 25920 |

## Programmes sans défaut, par séances et durée

| | 45 min | 60 min | 75 min | 90 min |
|---|---:|---:|---:|---:|
| 2 séances | 85,1 % | 95,7 % | 95,2 % | 95,4 % |
| 3 séances | 62,7 % | 86,5 % | 92,7 % | 97,5 % |
| 4 séances | 88,3 % | 91,7 % | 99,5 % | 100,0 % |
| 5 séances | 88,9 % | 99,4 % | 99,8 % | 100,0 % |
| 6 séances | 93,2 % | 99,4 % | 100,0 % | 99,5 % |

## Où ça coince

### Aucun grand muscle délaissé, quadriceps et ischios travaillés en direct — 98,1 %

*Pourquoi ce critère :* Erreur déjà vue : jambes oubliées. Les bras et les fessiers peuvent être travaillés indirectement (tirages, développés, squats). Un muscle sous la moitié du bas de la cible est un défaut quand un autre muscle (non prioritaire) reçoit sa dose complète : le temps aurait pu être mieux partagé. Si aucun muscle n'atteint la cible, c'est le temps qui manque (et l'utilisateur est prévenu).

Réglages les plus touchés : 45 min (94,9 %) · 2 j (95,4 %) · Quadriceps+Ischios+Dorsaux (96,0 %) · force (96,8 %) · salle (97,7 %) · élevée (97,7 %)

Exemples :
- muscle · 2 j · 45 min · débutant · salle · efficace · socle · Fessiers+Pectoraux → Épaules latérales 2 < 2.5 alors que Dorsaux a 6 ; Épaules arrière 2 < 2.5 alors que Dorsaux a 6
- muscle · 2 j · 45 min · débutant · salle · efficace · socle · Quadriceps+Ischios+Dorsaux → Épaules arrière 2 < 2.5 alors que Pectoraux a 6
- muscle · 2 j · 45 min · débutant · salle · efficace · identique · Quadriceps+Ischios+Dorsaux → Épaules arrière 2 < 2.5 alors que Pectoraux a 6
- muscle · 2 j · 45 min · débutant · haltères · efficace · socle · Fessiers+Pectoraux → Épaules arrière 2 < 2.5 alors que Dorsaux a 5 ; Ischios 2 < 2.5 alors que Dorsaux a 5
- muscle · 2 j · 45 min · débutant · haltères · efficace · socle · Quadriceps+Ischios+Dorsaux → Épaules arrière 2 < 2.5 alors que Pectoraux a 6

### Aucun muscle très au-delà de la cible — 99,9 %

*Pourquoi ce critère :* Au-delà du haut de la cible, les gains sont marginaux et la fatigue monte (rendements décroissants).

Réglages les plus touchés : Quadriceps+Ischios+Dorsaux (99,7 %) · 3 j (99,8 %) · salle (99,8 %) · 90 min (99,8 %) · force (99,8 %) · efficace (99,9 %)

Exemples :
- force · 3 j · 75 min · débutant · salle · efficace · socle · Quadriceps+Ischios+Dorsaux → Haut du dos 12.5 > 10
- force · 3 j · 75 min · débutant · salle · efficace · identique · Quadriceps+Ischios+Dorsaux → Haut du dos 13 > 10
- force · 3 j · 75 min · intermédiaire · salle · efficace · socle · Quadriceps+Ischios+Dorsaux → Haut du dos 12.5 > 10
- force · 3 j · 75 min · intermédiaire · salle · efficace · identique · Quadriceps+Ischios+Dorsaux → Haut du dos 13 > 10
- force · 3 j · 75 min · avancé · salle · efficace · socle · Quadriceps+Ischios+Dorsaux → Haut du dos 12.5 > 10

### Les muscles prioritaires reçoivent nettement plus — 96,4 %

*Pourquoi ce critère :* Promesse du réglage « muscles prioritaires » : viser le bas de la cible + 4 séries (plafonné au haut). Si le temps manque, un prioritaire doit au moins recevoir autant que le mieux servi des autres muscles.

Réglages les plus touchés : 45 min (92,4 %) · élevée (92,7 %) · Quadriceps+Ischios+Dorsaux (93,1 %) · poids du corps (94,7 %) · 3 j (94,8 %) · les deux (95,3 %)

Exemples :
- muscle · 2 j · 45 min · débutant · salle · élevée · variée · Quadriceps+Ischios+Dorsaux → Ischios 7 < 18.5 (un autre muscle a 7.5)
- muscle · 2 j · 45 min · débutant · haltères · élevée · variée · Quadriceps+Ischios+Dorsaux → Ischios 7 < 18.5 (un autre muscle a 7.5)
- muscle · 2 j · 45 min · débutant · poids du corps · efficace · identique · Fessiers+Pectoraux → Pectoraux 5 < 8.5 (un autre muscle a 6)
- muscle · 2 j · 45 min · débutant · poids du corps · efficace · variée · Quadriceps+Ischios+Dorsaux → Ischios 6 < 8.5 (un autre muscle a 7.5)
- muscle · 2 j · 45 min · débutant · poids du corps · optimale · variée · Quadriceps+Ischios+Dorsaux → Ischios 7 < 13.5 (un autre muscle a 7.5)

### Chaque grand muscle travaillé au moins 2 fois par semaine — 96,8 %

*Pourquoi ce critère :* Fréquence de 2×/semaine affichée comme repère (Schoenfeld 2016, Pelland 2026). Une séance compte si le muscle y reçoit au moins 2 séries effectives (le travail indirect compte pour moitié). Applicable dès 3 séances.

Réglages les plus touchés : 3 j (89,0 %) · 45 min (90,2 %) · force (91,1 %) · Quadriceps+Ischios+Dorsaux (94,7 %) · élevée (94,9 %) · Fessiers+Pectoraux (95,8 %)

Exemples :
- muscle · 3 j · 45 min · débutant · salle · efficace · identique · Quadriceps+Ischios+Dorsaux → Épaules arrière 1×
- muscle · 3 j · 45 min · débutant · salle · optimale · identique · Quadriceps+Ischios+Dorsaux → Triceps 1×
- muscle · 3 j · 45 min · débutant · salle · élevée · socle · Fessiers+Pectoraux → Ischios 1× ; Biceps 1×
- muscle · 3 j · 45 min · débutant · salle · élevée · socle · Quadriceps+Ischios+Dorsaux → Épaules arrière 1× ; Triceps 0×
- muscle · 3 j · 45 min · débutant · salle · élevée · identique · Fessiers+Pectoraux → Ischios 1×

### Pas deux exercices d'isolation pour un même muscle quand un seul suffit — 99,9 %

*Pourquoi ce critère :* Erreur déjà vue : 2 séries d'élévations latérales à la poulie et 2 aux haltères dans la même séance. Un seul exercice porte jusqu'à 5 séries : au-delà, une seconde variante a du sens (ex. deux curls de 3 séries un jour de tirage) ; en dessous, c'est du temps d'installation perdu.

Réglages les plus touchés : optimale (99,8 %) · variée (99,9 %) · 2 j (99,9 %) · Biceps (99,9 %) · 75 min (99,9 %) · 3 j (99,9 %)

Exemples :
- muscle · 2 j · 75 min · intermédiaire · poids du corps · optimale · variée · Biceps → Full body A : Leg curl glissé 3× et Nordic curl (ischios) 2×
- muscle · 2 j · 75 min · avancé · poids du corps · optimale · variée · Biceps → Full body A : Leg curl glissé 3× et Nordic curl (ischios) 2×
- muscle · 3 j · 60 min · intermédiaire · poids du corps · optimale · variée · Biceps → Full body A : Leg curl glissé 3× et Nordic curl (ischios) 2×
- muscle · 3 j · 60 min · avancé · poids du corps · optimale · variée · Biceps → Full body A : Leg curl glissé 3× et Nordic curl (ischios) 2×
- force · 5 j · 75 min · débutant · salle · élevée · socle · Quadriceps+Ischios+Dorsaux → Pull : Curl incliné haltères 2× et Curl barre EZ 2×

## Les programmes les plus en échec

**force · 3 j · 45 min · débutant · salle · efficace · identique · Quadriceps+Ischios+Dorsaux** — 3 critères échoués
- couverture : Épaules arrière 2 < 2.5 alors que Pectoraux a 6
- priorites : Quadriceps 7 < 8.5 (un autre muscle a 8) ; Dorsaux 6 < 8.5 (un autre muscle a 8)
- frequence : Épaules arrière 1× ; Biceps 0× ; Triceps 0×

**force · 3 j · 45 min · débutant · salle · efficace · variée · Quadriceps+Ischios+Dorsaux** — 3 critères échoués
- couverture : Épaules latérales 2 < 2.5 alors que Haut du dos a 10.5 ; Triceps 2 < 2.5 alors que Haut du dos a 10.5
- priorites : Quadriceps 8 < 8.5 (un autre muscle a 10.5) ; Ischios 8 < 8.5 (un autre muscle a 10.5)
- frequence : Épaules latérales 1× ; Épaules arrière 1× ; Triceps 0×

**force · 3 j · 45 min · débutant · salle · optimale · variée · Quadriceps+Ischios+Dorsaux** — 3 critères échoués
- couverture : Pectoraux 4 < 5 alors que Haut du dos a 10.5 ; Épaules latérales 3 < 5 alors que Haut du dos a 10.5 ; Épaules arrière 3 < 5 alors que Haut du dos a 10.5
- priorites : Quadriceps 10 < 13.5 (un autre muscle a 10.5) ; Ischios 8 < 13.5 (un autre muscle a 10.5) ; Dorsaux 10 < 13.5 (un autre muscle a 10.5)
- frequence : Épaules latérales 1× ; Épaules arrière 1× ; Triceps 1×

**force · 3 j · 45 min · intermédiaire · salle · efficace · identique · Quadriceps+Ischios+Dorsaux** — 3 critères échoués
- couverture : Épaules arrière 2 < 2.5 alors que Pectoraux a 6
- priorites : Quadriceps 7 < 8.5 (un autre muscle a 8) ; Dorsaux 6 < 8.5 (un autre muscle a 8)
- frequence : Épaules arrière 1× ; Biceps 0× ; Triceps 0×

**force · 3 j · 45 min · intermédiaire · salle · efficace · variée · Quadriceps+Ischios+Dorsaux** — 3 critères échoués
- couverture : Épaules latérales 2 < 2.5 alors que Haut du dos a 10.5 ; Triceps 2 < 2.5 alors que Haut du dos a 10.5
- priorites : Quadriceps 8 < 8.5 (un autre muscle a 10.5) ; Ischios 8 < 8.5 (un autre muscle a 10.5)
- frequence : Épaules latérales 1× ; Épaules arrière 1× ; Triceps 0×

**force · 3 j · 45 min · intermédiaire · salle · optimale · variée · Quadriceps+Ischios+Dorsaux** — 3 critères échoués
- couverture : Pectoraux 4 < 5 alors que Haut du dos a 10.5 ; Épaules latérales 3 < 5 alors que Haut du dos a 10.5 ; Épaules arrière 3 < 5 alors que Haut du dos a 10.5
- priorites : Quadriceps 10 < 13.5 (un autre muscle a 10.5) ; Ischios 8 < 13.5 (un autre muscle a 10.5) ; Dorsaux 10 < 13.5 (un autre muscle a 10.5)
- frequence : Épaules latérales 1× ; Épaules arrière 1× ; Triceps 1×

**force · 3 j · 45 min · avancé · salle · efficace · identique · Quadriceps+Ischios+Dorsaux** — 3 critères échoués
- couverture : Épaules arrière 2 < 2.5 alors que Pectoraux a 6
- priorites : Quadriceps 7 < 8.5 (un autre muscle a 8) ; Dorsaux 6 < 8.5 (un autre muscle a 8)
- frequence : Épaules arrière 1× ; Biceps 0× ; Triceps 0×

**force · 3 j · 45 min · avancé · salle · efficace · variée · Quadriceps+Ischios+Dorsaux** — 3 critères échoués
- couverture : Épaules latérales 2 < 2.5 alors que Haut du dos a 10.5 ; Triceps 2 < 2.5 alors que Haut du dos a 10.5
- priorites : Quadriceps 8 < 8.5 (un autre muscle a 10.5) ; Ischios 8 < 8.5 (un autre muscle a 10.5)
- frequence : Épaules latérales 1× ; Épaules arrière 1× ; Triceps 0×
