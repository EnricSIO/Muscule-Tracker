# Évaluation du générateur

25920 programmes générés (toutes les combinaisons de réglages), 17 critères, 8.6 s.

**Programmes sans aucun défaut : 54,8 %** (référence : 54,8 %)

| Critère | Réussite | Réf. | Cas concernés |
|---|---:|---:|---:|
| Bon nombre de séances, au moins 3 exercices chacune | 100,0 % | 100,0 % | 25920 |
| Chaque séance tient dans la durée choisie | 100,0 % | 100,0 % | 25920 |
| Aucun exercice en double dans une séance | 100,0 % | 100,0 % | 25920 |
| Uniquement du matériel disponible | 100,0 % | 100,0 % | 25920 |
| Aucun grand muscle délaissé, quadriceps et ischios travaillés en direct | 84,6 % | 84,6 % | 25920 |
| Pas de muscle sous la cible s'il reste du temps | 88,5 % | 88,5 % | 25920 |
| Tout muscle sous la cible est signalé à l'utilisateur | 100,0 % | 100,0 % | 25920 |
| Aucun muscle très au-delà de la cible | 91,0 % | 91,0 % | 25920 |
| Les muscles prioritaires reçoivent nettement plus | 93,0 % | 93,0 % | 19440 |
| Chaque grand muscle travaillé au moins 2 fois par semaine | 84,8 % | 84,8 % | 20736 |
| Au plus 11 séries par muscle et par séance | 100,0 % | 100,0 % | 25920 |
| Tirage au moins égal à 80 % de la poussée | 100,0 % | 100,0 % | 19440 |
| Supersets entre muscles non concurrents | 100,0 % | 100,0 % | 25920 |
| Objectif force en salle : squat, développé couché et soulevé de terre, en reps basses | 100,0 % | 100,0 % | 2160 |
| Objectif muscle ou forme en salle : pas de barre lourde imposée | 100,0 % | 100,0 % | 4320 |
| Débutant : aucun exercice marqué « intermédiaire ou plus » | 100,0 % | 100,0 % | 8640 |
| Chaque exercice a une consigne d'exécution | 100,0 % | 100,0 % | 25920 |

## Où ça coince

### Aucun grand muscle délaissé, quadriceps et ischios travaillés en direct — 84,6 %

*Pourquoi ce critère :* Erreur déjà vue : jambes oubliées. Les bras et les fessiers peuvent être travaillés indirectement (tirages, développés, squats), mais chaque grand muscle doit recevoir au moins la moitié du bas de la cible.

Réglages les plus touchés : 2 j (54,7 %) · 45 min (67,0 %) · élevée (70,4 %) · Quadriceps+Ischios+Dos (77,1 %) · 3 j (78,8 %) · force (79,8 %)

Exemples :
- muscle · 2 j · 45 min · débutant · salle · efficace · socle · Quadriceps+Ischios+Dos → Épaules 2 < 2.5 ; Triceps 2 < 2.5
- muscle · 2 j · 45 min · débutant · salle · efficace · identique · Quadriceps+Ischios+Dos → Épaules 2 < 2.5 ; Triceps 2 < 2.5
- muscle · 2 j · 45 min · débutant · salle · efficace · variée · Biceps → Quadriceps 2 < 2.5
- muscle · 2 j · 45 min · débutant · salle · efficace · variée · Fessiers+Pectoraux → Quadriceps 2 < 2.5
- muscle · 2 j · 45 min · débutant · salle · efficace · variée · Quadriceps+Ischios+Dos → Triceps 2 < 2.5

### Pas de muscle sous la cible s'il reste du temps — 88,5 %

*Pourquoi ce critère :* Un muscle sous la cible n'est acceptable que si les séances sont déjà pleines.

Réglages les plus touchés : élevée (74,6 %) · poids du corps (79,3 %) · 90 min (80,1 %) · aucune (84,6 %) · 6 j (84,7 %) · 5 j (85,3 %)

Exemples :
- muscle · 2 j · 60 min · débutant · poids du corps · efficace · identique · aucune → Épaules 2 sous 5 alors que 2 séance(s) ont ≥ 8 min de marge
- muscle · 2 j · 60 min · débutant · poids du corps · efficace · identique · Biceps → Épaules 2 sous 5 alors que 1 séance(s) ont ≥ 8 min de marge
- muscle · 2 j · 60 min · intermédiaire · poids du corps · efficace · identique · aucune → Épaules 2 sous 5 alors que 2 séance(s) ont ≥ 8 min de marge
- muscle · 2 j · 60 min · intermédiaire · poids du corps · efficace · identique · Biceps → Épaules 2 sous 5 alors que 1 séance(s) ont ≥ 8 min de marge
- muscle · 2 j · 60 min · avancé · poids du corps · efficace · identique · aucune → Épaules 2 sous 5 alors que 2 séance(s) ont ≥ 8 min de marge

### Aucun muscle très au-delà de la cible — 91,0 %

*Pourquoi ce critère :* Au-delà du haut de la cible, les gains sont marginaux et la fatigue monte (rendements décroissants).

Réglages les plus touchés : efficace (73,0 %) · 6 j (73,1 %) · 5 j (88,3 %) · Biceps (88,4 %) · salle (88,5 %) · identique (88,5 %)

Exemples :
- muscle · 3 j · 45 min · débutant · poids du corps · efficace · identique · aucune → Dos 15 > 10
- muscle · 3 j · 45 min · débutant · poids du corps · efficace · identique · Biceps → Dos 15.5 > 10
- muscle · 3 j · 45 min · intermédiaire · poids du corps · efficace · identique · aucune → Dos 15 > 10
- muscle · 3 j · 45 min · intermédiaire · poids du corps · efficace · identique · Biceps → Dos 15.5 > 10
- muscle · 3 j · 45 min · avancé · poids du corps · efficace · identique · aucune → Dos 15 > 10

### Les muscles prioritaires reçoivent nettement plus — 93,0 %

*Pourquoi ce critère :* Promesse du réglage « muscles prioritaires » : viser le bas de la cible + 4 séries (plafonné au haut). Si le temps manque, un prioritaire doit au moins recevoir autant que le mieux servi des autres muscles.

Réglages les plus touchés : Fessiers+Pectoraux (81,4 %) · poids du corps (82,7 %) · élevée (89,5 %) · 6 j (90,6 %) · optimale (91,1 %) · 45 min (91,9 %)

Exemples :
- muscle · 2 j · 45 min · débutant · poids du corps · efficace · identique · Biceps → Biceps 8 < 8.5 (un autre muscle a 8.5)
- muscle · 2 j · 45 min · débutant · poids du corps · élevée · variée · Fessiers+Pectoraux → Pectoraux 5 < 18.5 (un autre muscle a 7)
- muscle · 2 j · 45 min · intermédiaire · poids du corps · efficace · identique · Biceps → Biceps 8 < 8.5 (un autre muscle a 8.5)
- muscle · 2 j · 45 min · intermédiaire · poids du corps · optimale · variée · Fessiers+Pectoraux → Pectoraux 5 < 13.5 (un autre muscle a 7)
- muscle · 2 j · 45 min · intermédiaire · poids du corps · élevée · variée · Fessiers+Pectoraux → Pectoraux 5 < 18.5 (un autre muscle a 7)

### Chaque grand muscle travaillé au moins 2 fois par semaine — 84,8 %

*Pourquoi ce critère :* Fréquence de 2×/semaine affichée comme repère (Schoenfeld 2016, Pelland 2026). Une séance compte si le muscle y reçoit au moins 2 séries effectives (le travail indirect compte pour moitié). Applicable dès 3 séances.

Réglages les plus touchés : 3 j (41,2 %) · 45 min (77,3 %) · socle (80,2 %) · efficace (81,9 %) · poids du corps (82,0 %) · Quadriceps+Ischios+Dos (82,0 %)

Exemples :
- muscle · 3 j · 45 min · débutant · salle · efficace · socle · aucune → Fessiers 1× ; Biceps 1×
- muscle · 3 j · 45 min · débutant · salle · efficace · socle · Biceps → Triceps 1×
- muscle · 3 j · 45 min · débutant · salle · efficace · socle · Fessiers+Pectoraux → Biceps 1× ; Triceps 1×
- muscle · 3 j · 45 min · débutant · salle · efficace · socle · Quadriceps+Ischios+Dos → Fessiers 1× ; Biceps 1×
- muscle · 3 j · 45 min · débutant · salle · efficace · identique · Quadriceps+Ischios+Dos → Épaules 1× ; Triceps 1×

## Les programmes les plus en échec

**muscle · 3 j · 60 min · débutant · poids du corps · efficace · identique · aucune** — 3 critères échoués
- volume-temps : Épaules 3 sous 5 alors que 3 séance(s) ont ≥ 8 min de marge
- volume-exces : Dos 15 > 10
- frequence : Épaules 0×

**muscle · 3 j · 60 min · débutant · poids du corps · efficace · identique · Biceps** — 3 critères échoués
- volume-temps : Épaules 3 sous 5 alors que 3 séance(s) ont ≥ 8 min de marge
- volume-exces : Dos 15.5 > 10
- frequence : Épaules 0×

**muscle · 3 j · 60 min · débutant · poids du corps · efficace · identique · Fessiers+Pectoraux** — 3 critères échoués
- volume-temps : Épaules 4.5 sous 5 alors que 3 séance(s) ont ≥ 8 min de marge
- volume-exces : Dos 15 > 10
- frequence : Épaules 0×

**muscle · 3 j · 60 min · débutant · poids du corps · élevée · identique · Biceps** — 3 critères échoués
- couverture : Épaules 3.5 < 7.5
- priorites : Biceps 17 < 18.5 (un autre muscle a 17.5)
- frequence : Épaules 0×

**muscle · 3 j · 60 min · intermédiaire · poids du corps · efficace · identique · aucune** — 3 critères échoués
- volume-temps : Épaules 3 sous 5 alors que 3 séance(s) ont ≥ 8 min de marge
- volume-exces : Dos 15 > 10
- frequence : Épaules 0×

**muscle · 3 j · 60 min · intermédiaire · poids du corps · efficace · identique · Biceps** — 3 critères échoués
- volume-temps : Épaules 3 sous 5 alors que 3 séance(s) ont ≥ 8 min de marge
- volume-exces : Dos 15.5 > 10
- frequence : Épaules 0×

**muscle · 3 j · 60 min · intermédiaire · poids du corps · efficace · identique · Fessiers+Pectoraux** — 3 critères échoués
- volume-temps : Épaules 4.5 sous 5 alors que 3 séance(s) ont ≥ 8 min de marge
- volume-exces : Dos 15 > 10
- frequence : Épaules 0×

**muscle · 3 j · 60 min · avancé · poids du corps · efficace · identique · aucune** — 3 critères échoués
- volume-temps : Épaules 3 sous 5 alors que 3 séance(s) ont ≥ 8 min de marge
- volume-exces : Dos 15 > 10
- frequence : Épaules 0×
