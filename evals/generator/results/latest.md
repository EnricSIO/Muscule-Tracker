# Évaluation du générateur

25920 programmes générés (toutes les combinaisons de réglages), 19 critères, 31.6 s.

**Programmes sans aucun défaut : 97,8 %** (référence : 97,8 %)

| Critère | Réussite | Réf. | Cas concernés |
|---|---:|---:|---:|
| Bon nombre de séances, au moins 3 exercices chacune | 100,0 % | 100,0 % | 25920 |
| Chaque séance tient dans la durée choisie | 100,0 % | 100,0 % | 25920 |
| Aucun exercice en double dans une séance | 100,0 % | 100,0 % | 25920 |
| Uniquement du matériel disponible | 100,0 % | 100,0 % | 25920 |
| Aucun grand muscle délaissé, quadriceps et ischios travaillés en direct | 99,7 % | 99,7 % | 25920 |
| Pas de muscle sous la cible s'il reste du temps | 100,0 % | 100,0 % | 25920 |
| Tout muscle sous la cible est signalé à l'utilisateur | 100,0 % | 100,0 % | 25920 |
| Aucun muscle très au-delà de la cible | 100,0 % | 100,0 % | 25920 |
| Les muscles prioritaires reçoivent nettement plus | 99,2 % | 99,2 % | 19440 |
| Chaque grand muscle travaillé au moins 2 fois par semaine | 98,3 % | 98,3 % | 20736 |
| Au plus 11 séries par muscle et par séance | 100,0 % | 100,0 % | 25920 |
| Tirage au moins égal à 80 % de la poussée | 99,9 % | 99,9 % | 19440 |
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
| 2 séances | 96,1 % | 98,8 % | 98,6 % | 96,6 % |
| 3 séances | 75,9 % | 95,4 % | 98,3 % | 99,5 % |
| 4 séances | 99,2 % | 100,0 % | 100,0 % | 100,0 % |
| 5 séances | 99,4 % | 100,0 % | 100,0 % | 100,0 % |
| 6 séances | 99,0 % | 100,0 % | 100,0 % | 100,0 % |

## Où ça coince

### Aucun grand muscle délaissé, quadriceps et ischios travaillés en direct — 99,7 %

*Pourquoi ce critère :* Erreur déjà vue : jambes oubliées. Les bras et les fessiers peuvent être travaillés indirectement (tirages, développés, squats). Un muscle sous la moitié du bas de la cible est un défaut quand un autre muscle (non prioritaire) reçoit sa dose complète : le temps aurait pu être mieux partagé. Si aucun muscle n'atteint la cible, c'est le temps qui manque (et l'utilisateur est prévenu).

Réglages les plus touchés : 2 j (98,9 %) · 45 min (99,2 %) · force (99,4 %) · Fessiers+Pectoraux (99,4 %) · Quadriceps+Ischios+Dos (99,5 %) · identique (99,6 %)

Exemples :
- muscle · 2 j · 45 min · débutant · salle · efficace · identique · Quadriceps+Ischios+Dos → Triceps 2 < 2.5 alors que Pectoraux a 6
- muscle · 2 j · 45 min · débutant · haltères · efficace · identique · Quadriceps+Ischios+Dos → Triceps 2 < 2.5 alors que Pectoraux a 6
- muscle · 2 j · 45 min · intermédiaire · salle · efficace · identique · Quadriceps+Ischios+Dos → Triceps 2 < 2.5 alors que Pectoraux a 6
- muscle · 2 j · 45 min · intermédiaire · haltères · efficace · identique · Quadriceps+Ischios+Dos → Triceps 2 < 2.5 alors que Pectoraux a 6
- muscle · 2 j · 45 min · intermédiaire · poids du corps · optimale · variée · Fessiers+Pectoraux → Dos 4 < 5 alors que Épaules a 10 ; Quadriceps 2 < 5 alors que Épaules a 10

### Les muscles prioritaires reçoivent nettement plus — 99,2 %

*Pourquoi ce critère :* Promesse du réglage « muscles prioritaires » : viser le bas de la cible + 4 séries (plafonné au haut). Si le temps manque, un prioritaire doit au moins recevoir autant que le mieux servi des autres muscles.

Réglages les plus touchés : 2 j (98,0 %) · élevée (98,3 %) · Fessiers+Pectoraux (98,3 %) · 3 j (98,5 %) · identique (98,5 %) · poids du corps (98,6 %)

Exemples :
- muscle · 2 j · 45 min · débutant · poids du corps · optimale · identique · Quadriceps+Ischios+Dos → Dos 8 < 13.5 (un autre muscle a 9)
- muscle · 2 j · 45 min · débutant · poids du corps · élevée · identique · Quadriceps+Ischios+Dos → Dos 8 < 18.5 (un autre muscle a 9)
- muscle · 2 j · 45 min · débutant · poids du corps · élevée · variée · Fessiers+Pectoraux → Pectoraux 9 < 18.5 (un autre muscle a 9.5)
- muscle · 2 j · 60 min · débutant · poids du corps · optimale · identique · Quadriceps+Ischios+Dos → Dos 10 < 13.5 (un autre muscle a 10.5)
- muscle · 2 j · 60 min · débutant · poids du corps · optimale · variée · Fessiers+Pectoraux → Pectoraux 10 < 13.5 (un autre muscle a 11.5)

### Chaque grand muscle travaillé au moins 2 fois par semaine — 98,3 %

*Pourquoi ce critère :* Fréquence de 2×/semaine affichée comme repère (Schoenfeld 2016, Pelland 2026). Une séance compte si le muscle y reçoit au moins 2 séries effectives (le travail indirect compte pour moitié). Applicable dès 3 séances.

Réglages les plus touchés : 3 j (93,4 %) · 45 min (94,2 %) · force (95,3 %) · Quadriceps+Ischios+Dos (95,9 %) · élevée (97,4 %) · salle (97,9 %)

Exemples :
- muscle · 3 j · 45 min · débutant · salle · optimale · socle · Quadriceps+Ischios+Dos → Épaules 1×
- muscle · 3 j · 45 min · débutant · salle · optimale · identique · Quadriceps+Ischios+Dos → Triceps 0×
- muscle · 3 j · 45 min · débutant · salle · optimale · variée · Fessiers+Pectoraux → Biceps 1×
- muscle · 3 j · 45 min · débutant · salle · optimale · variée · Quadriceps+Ischios+Dos → Triceps 1×
- muscle · 3 j · 45 min · débutant · salle · élevée · socle · Quadriceps+Ischios+Dos → Épaules 1× ; Triceps 1×

### Tirage au moins égal à 80 % de la poussée — 99,9 %

*Pourquoi ce critère :* Équilibre poussée / tirage pour les épaules : le dos ne doit pas être loin derrière les pectoraux (sauf si seuls les pectoraux sont prioritaires).

Réglages les plus touchés : 3 j (99,8 %) · 45 min (99,8 %) · force (99,8 %) · poids du corps (99,8 %) · Biceps (99,9 %) · identique (99,9 %)

Exemples :
- force · 2 j · 45 min · intermédiaire · poids du corps · élevée · variée · aucune → Dos 4 pour Pectoraux 6
- force · 2 j · 45 min · avancé · poids du corps · élevée · variée · aucune → Dos 4 pour Pectoraux 6
- force · 3 j · 45 min · débutant · poids du corps · efficace · identique · Biceps → Dos 5 pour Pectoraux 8
- force · 3 j · 45 min · débutant · poids du corps · optimale · identique · Biceps → Dos 4 pour Pectoraux 8
- force · 3 j · 45 min · débutant · poids du corps · élevée · identique · Biceps → Dos 5 pour Pectoraux 8

## Les programmes les plus en échec

**muscle · 2 j · 60 min · débutant · poids du corps · optimale · variée · Fessiers+Pectoraux** — 2 critères échoués
- couverture : Biceps 4.5 < 5 alors que Épaules a 11.5
- priorites : Pectoraux 10 < 13.5 (un autre muscle a 11.5)

**muscle · 2 j · 90 min · débutant · poids du corps · élevée · variée · Quadriceps+Ischios+Dos** — 2 critères échoués
- couverture : Pectoraux 6.5 < 7.5 alors que Épaules a 15.5
- priorites : Quadriceps 15 < 18.5 (un autre muscle a 15.5)

**muscle · 3 j · 60 min · intermédiaire · poids du corps · élevée · identique · Quadriceps+Ischios+Dos** — 2 critères échoués
- couverture : Triceps 6 < 7.5 alors que Fessiers a 15.5
- priorites : Dos 15 < 18.5 (un autre muscle a 15.5)

**muscle · 3 j · 60 min · avancé · poids du corps · élevée · identique · Quadriceps+Ischios+Dos** — 2 critères échoués
- couverture : Triceps 6 < 7.5 alors que Fessiers a 15.5
- priorites : Dos 15 < 18.5 (un autre muscle a 15.5)

**force · 2 j · 45 min · débutant · poids du corps · efficace · variée · Fessiers+Pectoraux** — 2 critères échoués
- couverture : Quadriceps 2 < 2.5 alors que Épaules a 5
- priorites : Pectoraux 6 < 8.5 (un autre muscle a 6.5)

**force · 3 j · 45 min · débutant · salle · efficace · identique · Quadriceps+Ischios+Dos** — 2 critères échoués
- priorites : Quadriceps 6 < 8.5 (un autre muscle a 7)
- frequence : Épaules 1× ; Triceps 0×

**force · 3 j · 45 min · débutant · salle · optimale · socle · Fessiers+Pectoraux** — 2 critères échoués
- couverture : Quadriceps 4 < 5 alors que Dos a 10 ; Biceps 3.5 < 5 alors que Dos a 10
- frequence : Épaules 1× ; Biceps 0× ; Triceps 1×

**force · 3 j · 45 min · débutant · salle · élevée · socle · Fessiers+Pectoraux** — 2 critères échoués
- couverture : Ischios sans exercice direct
- frequence : Épaules 1× ; Ischios 1× ; Biceps 0×
