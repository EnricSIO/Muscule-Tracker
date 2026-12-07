# Évaluation du générateur

25920 programmes générés (toutes les combinaisons de réglages), 20 critères, 75.8 s.

**Programmes sans aucun défaut : 94,1 %** (référence : 97,8 %)

| Critère | Réussite | Réf. | Cas concernés |
|---|---:|---:|---:|
| Bon nombre de séances, au moins 3 exercices chacune | 100,0 % | 100,0 % | 25920 |
| Chaque séance tient dans la durée choisie | 100,0 % | 100,0 % | 25920 |
| Aucun exercice en double dans une séance | 100,0 % | 100,0 % | 25920 |
| Uniquement du matériel disponible | 100,0 % | 100,0 % | 25920 |
| Aucun grand muscle délaissé, quadriceps et ischios travaillés en direct | 98,2 % ▼ | 99,7 % | 25920 |
| Pas de muscle sous la cible s'il reste du temps | 100,0 % | 100,0 % | 25920 |
| Tout muscle sous la cible est signalé à l'utilisateur | 100,0 % | 100,0 % | 25920 |
| Aucun muscle très au-delà de la cible | 99,9 % | 100,0 % | 25920 |
| Les muscles prioritaires reçoivent nettement plus | 96,8 % ▼ | 99,2 % | 19440 |
| Chaque grand muscle travaillé au moins 2 fois par semaine | 97,1 % ▼ | 98,3 % | 20736 |
| Au plus 11 séries par muscle et par séance | 100,0 % | 100,0 % | 25920 |
| Tirage au moins égal à 80 % de la poussée | 100,0 % | 99,9 % | 19440 |
| Pas deux exercices d'isolation pour un même muscle quand un seul suffit | 99,9 % | – | 25920 |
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
| 2 séances | 87,6 % | 96,3 % | 95,4 % | 94,4 % |
| 3 séances | 62,7 % | 87,1 % | 93,7 % | 97,5 % |
| 4 séances | 90,8 % | 93,2 % | 99,8 % | 100,0 % |
| 5 séances | 90,5 % | 99,7 % | 99,8 % | 100,0 % |
| 6 séances | 94,8 % | 99,4 % | 100,0 % | 99,5 % |

## Où ça coince

### Aucun grand muscle délaissé, quadriceps et ischios travaillés en direct — 98,2 %

*Pourquoi ce critère :* Erreur déjà vue : jambes oubliées. Les bras et les fessiers peuvent être travaillés indirectement (tirages, développés, squats). Un muscle sous la moitié du bas de la cible est un défaut quand un autre muscle (non prioritaire) reçoit sa dose complète : le temps aurait pu être mieux partagé. Si aucun muscle n'atteint la cible, c'est le temps qui manque (et l'utilisateur est prévenu).

Réglages les plus touchés : 45 min (95,3 %) · 2 j (96,0 %) · Quadriceps+Ischios+Dorsaux (96,3 %) · force (96,9 %) · 3 j (97,6 %) · salle (97,7 %)

Exemples :
- muscle · 2 j · 45 min · débutant · salle · efficace · socle · Biceps → Épaules arrière 2 < 2.5 alors que Pectoraux a 5
- muscle · 2 j · 45 min · débutant · salle · efficace · socle · Fessiers+Pectoraux → Épaules latérales 2 < 2.5 alors que Dorsaux a 6 ; Épaules arrière 2 < 2.5 alors que Dorsaux a 6
- muscle · 2 j · 45 min · débutant · salle · efficace · socle · Quadriceps+Ischios+Dorsaux → Épaules arrière 2 < 2.5 alors que Pectoraux a 6
- muscle · 2 j · 45 min · débutant · salle · efficace · identique · Quadriceps+Ischios+Dorsaux → Épaules arrière 2 < 2.5 alors que Pectoraux a 6
- muscle · 2 j · 45 min · débutant · haltères · efficace · socle · Fessiers+Pectoraux → Épaules arrière 2 < 2.5 alors que Quadriceps a 6

### Pas de muscle sous la cible s'il reste du temps — 100,0 %

*Pourquoi ce critère :* Un muscle sous la cible n'est acceptable que si les séances sont déjà pleines.

Réglages les plus touchés : 2 j (100,0 %) · aucune (100,0 %) · 90 min (100,0 %) · forme (100,0 %) · socle (100,0 %) · optimale (100,0 %)

Exemples :
- forme · 2 j · 90 min · intermédiaire · poids du corps · optimale · socle · aucune → Épaules latérales 9.5 sous 10 alors que 1 séance(s) ont ≥ 8 min de marge
- forme · 2 j · 90 min · avancé · poids du corps · optimale · socle · aucune → Épaules latérales 9.5 sous 10 alors que 1 séance(s) ont ≥ 8 min de marge

### Aucun muscle très au-delà de la cible — 99,9 %

*Pourquoi ce critère :* Au-delà du haut de la cible, les gains sont marginaux et la fatigue monte (rendements décroissants).

Réglages les plus touchés : Quadriceps+Ischios+Dorsaux (99,7 %) · 3 j (99,8 %) · salle (99,8 %) · 90 min (99,8 %) · force (99,8 %) · efficace (99,9 %)

Exemples :
- force · 3 j · 75 min · débutant · salle · efficace · socle · Quadriceps+Ischios+Dorsaux → Haut du dos 12.5 > 10
- force · 3 j · 75 min · débutant · salle · efficace · identique · Quadriceps+Ischios+Dorsaux → Haut du dos 13 > 10
- force · 3 j · 75 min · intermédiaire · salle · efficace · socle · Quadriceps+Ischios+Dorsaux → Haut du dos 12.5 > 10
- force · 3 j · 75 min · intermédiaire · salle · efficace · identique · Quadriceps+Ischios+Dorsaux → Haut du dos 13 > 10
- force · 3 j · 75 min · avancé · salle · efficace · socle · Quadriceps+Ischios+Dorsaux → Haut du dos 12.5 > 10

### Les muscles prioritaires reçoivent nettement plus — 96,8 %

*Pourquoi ce critère :* Promesse du réglage « muscles prioritaires » : viser le bas de la cible + 4 séries (plafonné au haut). Si le temps manque, un prioritaire doit au moins recevoir autant que le mieux servi des autres muscles.

Réglages les plus touchés : 45 min (93,6 %) · élevée (94,0 %) · Quadriceps+Ischios+Dorsaux (94,3 %) · 3 j (94,8 %) · poids du corps (95,3 %) · les deux (95,9 %)

Exemples :
- muscle · 2 j · 45 min · débutant · haltères · efficace · variée · Fessiers+Pectoraux → Fessiers 7 < 8.5 (un autre muscle a 7.5)
- muscle · 2 j · 45 min · débutant · haltères · élevée · variée · Quadriceps+Ischios+Dorsaux → Ischios 7 < 18.5 (un autre muscle a 7.5)
- muscle · 2 j · 45 min · débutant · poids du corps · efficace · variée · Quadriceps+Ischios+Dorsaux → Ischios 6 < 8.5 (un autre muscle a 7.5)
- muscle · 2 j · 45 min · intermédiaire · haltères · efficace · variée · Fessiers+Pectoraux → Fessiers 7 < 8.5 (un autre muscle a 7.5)
- muscle · 2 j · 45 min · intermédiaire · haltères · élevée · variée · Quadriceps+Ischios+Dorsaux → Ischios 7 < 18.5 (un autre muscle a 7.5)

### Chaque grand muscle travaillé au moins 2 fois par semaine — 97,1 %

*Pourquoi ce critère :* Fréquence de 2×/semaine affichée comme repère (Schoenfeld 2016, Pelland 2026). Une séance compte si le muscle y reçoit au moins 2 séries effectives (le travail indirect compte pour moitié). Applicable dès 3 séances.

Réglages les plus touchés : 3 j (89,7 %) · 45 min (90,9 %) · force (91,9 %) · Quadriceps+Ischios+Dorsaux (94,7 %) · élevée (95,4 %) · salle (96,7 %)

Exemples :
- muscle · 3 j · 45 min · débutant · salle · efficace · identique · Quadriceps+Ischios+Dorsaux → Épaules arrière 1×
- muscle · 3 j · 45 min · débutant · salle · optimale · identique · Quadriceps+Ischios+Dorsaux → Triceps 1×
- muscle · 3 j · 45 min · débutant · salle · élevée · socle · Biceps → Fessiers 1×
- muscle · 3 j · 45 min · débutant · salle · élevée · socle · Quadriceps+Ischios+Dorsaux → Triceps 0×
- muscle · 3 j · 45 min · débutant · salle · élevée · identique · Quadriceps+Ischios+Dorsaux → Épaules arrière 1× ; Triceps 0×

### Pas deux exercices d'isolation pour un même muscle quand un seul suffit — 99,9 %

*Pourquoi ce critère :* Erreur déjà vue : 2 séries d'élévations latérales à la poulie et 2 aux haltères dans la même séance. Un seul exercice porte jusqu'à 5 séries : au-delà, une seconde variante a du sens (ex. deux curls de 3 séries un jour de tirage) ; en dessous, c'est du temps d'installation perdu.

Réglages les plus touchés : aucune (99,8 %) · 2 j (99,8 %) · salle (99,8 %) · optimale (99,8 %) · 90 min (99,8 %) · 3 j (99,8 %)

Exemples :
- muscle · 2 j · 90 min · débutant · salle · optimale · identique · aucune → Full body A : Élévations en Y (Y-raise) 2× et Élévations latérales poulie 3×
- muscle · 2 j · 90 min · débutant · haltères · optimale · identique · aucune → Full body A : Élévations en Y (Y-raise) 2× et Élévations latérales haltères 3×
- muscle · 2 j · 90 min · intermédiaire · salle · optimale · identique · aucune → Full body A : Élévations en Y (Y-raise) 2× et Élévations latérales poulie 3×
- muscle · 2 j · 90 min · intermédiaire · haltères · optimale · identique · aucune → Full body A : Élévations en Y (Y-raise) 2× et Élévations latérales haltères 3×
- muscle · 2 j · 90 min · avancé · salle · optimale · identique · aucune → Full body A : Élévations en Y (Y-raise) 2× et Élévations latérales poulie 3×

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
