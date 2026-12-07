---
name: ameliorer-generateur
description: Modifie ou corrige le générateur de programmes de Muscu Log (src/engine/generator.ts) en suivant la méthode d'évaluation du projet (evals/generator) — un changement à la fois, mesuré sur 25 920 programmes, gardé seulement s'il améliore le score, consigné dans le journal. À utiliser pour tout changement du générateur, tout défaut signalé sur un programme généré, tout nouveau critère d'évaluation, ou un échec de `npm run eval`.
---

# Améliorer le générateur

L'évaluation (`evals/generator/`) génère un programme par combinaison de réglages
(objectif × séances × durée × niveau × matériel × volume × variation × priorités = 25 920)
et note chacun sur des critères oui / non (`checks.ts`). `baseline.json` fige les scores ;
une baisse de plus de 0,1 point sur un critère fait échouer `npm run eval` et la CI.
Lire `evals/generator/LOG.md` avant de commencer : il dit ce qui a déjà été essayé et abandonné.

## La boucle

1. **Un défaut nouveau ? Le mesurer d'abord.** Si aucun critère ne le détecte, ajouter le critère
   dans `checks.ts` (`id`, `label`, `why` qui raconte l'erreur vue, `applies` si le critère ne vaut
   que pour certains réglages, `run` qui renvoie la liste des problèmes lisibles).
   Leçon : le superset qui s'intercalait dans le socle des full body a fait « monter » le score
   pendant des heures parce qu'aucun critère ne le voyait ; c'est un test e2e qui l'a révélé.
2. **Un seul changement** dans `src/engine/generator.ts`.
3. `npx tsc --noEmit -p . && npm run eval`, puis lire `evals/generator/results/latest.md` :
   tableau par critère (▲ / ▼ contre la référence), tableau séances × durée, réglages les plus
   touchés, exemples, programmes les plus en échec.
4. **Décider** :
   - score global en hausse et aucun critère en baisse → garder ;
   - sinon → annuler (`git checkout -- src/engine/generator.ts` ou défaire à la main) et noter l'essai ;
   - exception : une baisse est acceptable si le changement **corrige une promesse non tenue**
     (l'ancien score comptait comme réussis des programmes faux). L'écrire noir sur blanc dans le journal.
5. **Lire de vrais programmes**, pas seulement les chiffres (voir plus bas) : un critère ne voit
   que ce qu'on lui a appris à voir.
6. Une fois la série de changements finie :
   - entrée dans `LOG.md` : date, défaut, changements dans l'ordre avec l'effet de chacun,
     tableau avant / après des critères touchés, **essais abandonnés**, cas encore difficiles et pourquoi ;
   - `UPDATE_BASELINE=1 npm run eval` puis `npm run eval` (doit passer) ;
   - si le nombre de critères a changé : mettre à jour la puce « Évaluation du générateur » du `README.md` ;
   - `npm test` (tests unitaires du générateur) et `npm run e2e` : le test
     « générateur : changer / saisir / retirer un exercice » vérifie le socle identique sur 3 séances ;
   - publier avec le skill `verifier-publier`.

## Règles du domaine à ne pas casser

- **Durée** : aucune séance ne dépasse la durée choisie ; **11 séries max par muscle et par séance**.
- **13 muscles** : dos = dorsaux + haut du dos ; épaule = avant + latérale + arrière. L'avant d'épaule
  n'a pas de cible (`MAJOR_MUSCLES` l'exclut). Équilibre poussée / tirage : `backVolume`.
- **Volume** en séries effectives (1er muscle = 1, chaque secondaire = 0,5) ; cibles efficace 5-10, optimale 10-20,
  élevée 15-24 ; un muscle prioritaire vise min(haut, bas + 4).
- **Fréquence** dès 3 séances : chaque grand muscle ≥ 2 séances avec ≥ 2 séries effectives.
- **Socle des full body** (≤ 3 séances, variation « socle » ou « identique ») : les 3 mouvements
  principaux ouvrent chaque séance ; ne jamais les retirer ni insérer un exercice entre eux.
- **Supersets** : muscles non concurrents, et seulement des exercices prévus avec ≤ 160 s de repos
  (en superset le repos réel devient ~160 s) : jamais un mouvement lourd (≤ 6 reps).
- **Force en salle** : squat, développé couché et soulevé de terre chacun en reps basses au moins
  une fois ; en mode identique, le mouvement de tête tourne (validé par l'utilisateur).
- **Muscle / forme en salle** : pas de squat barre ni de soulevé de terre imposés.
- **Pas de doublon d'isolation** : deux isolations d'un même muscle dans une séance seulement si
  elles dépassent 5 séries à elles deux (sinon `mergeIsolation` les fusionne).
- Ce qui reste sous la cible doit être **signalé à l'utilisateur** dans les notes du programme.
- Corriger un critère trop sévère est permis dans `checks.ts`, avec la justification, jamais pour
  faire passer un programme qu'on jugerait mauvais en le lisant.

## Lire des programmes générés

```bash
cp .claude/skills/ameliorer-generateur/scripts/dbg.eval.ts evals/generator/dbg.eval.ts
CASES='[{"days":3,"duration":45},{"goal":"strength","days":3,"duration":75,"equipment":"bw"}]' \
  npx vitest run --config vitest.eval.config.ts evals/generator/dbg.eval.ts --silent=false 2>&1 \
  | grep -E "^##|min\): |^vol"
rm evals/generator/dbg.eval.ts   # ne jamais le committer
```

Chaque cas complète des réglages par défaut (muscle, 3 séances, 60 min, intermédiaire, salle,
optimale, socle, sans priorité). Sortie : une ligne par séance
(`nom (minutes): exercice séries×reps rrepos [SS]`), puis le volume par muscle.
Relire comme un pratiquant : ordre des exercices, mouvements lourds en tête, supersets sensés,
séances A/B/C cohérentes entre elles.

## Cas encore difficiles (fin 2026)

3 séances de 45 min (~76 % sans défaut) : avec un socle de 3 mouvements, 2-3 priorités et un
volume élevé, il n'y a pas la place pour tout. Ne pas s'acharner au prix d'autres critères ;
vérifier plutôt que le manque est bien signalé.
