---
name: captures-ecran
description: Capture les écrans de Muscu Log avec des données réalistes (mobile et ordinateur), vérifie au pixel près que le mobile n'a pas bougé, et contrôle un rendu par mesure plutôt qu'à l'œil. À utiliser après toute modification d'interface (CSS, vues React), pour montrer un résultat à l'utilisateur, ou pour mettre à jour les captures du README (docs/screenshots).
---

# Captures et contrôle visuel

L'app a deux mises en page : **téléphone** (< 1024 px, la salle : faire sa séance) et
**ordinateur** (≥ 1024 px, la maison : planifier, analyser). Les règles ordinateur vivent dans des
blocs `@media (min-width: 1024px)` de `src/styles.css` et dans `useWide()` (`src/ui/common.tsx`).
Un changement pensé pour l'une ne doit pas modifier l'autre. Design : voir `DESIGN.md` et le skill `impeccable`.

## Capturer

```bash
npx vite build
node .claude/skills/captures-ecran/scripts/captures.cjs <dossier> [mobile|ordi|tout] [1|2]
```

- Le script lance son propre serveur (port aléatoire), remplit l'app avec 10 semaines
  d'historique (3 séances / semaine, charges en progression, quelques records) et capture 9 écrans :
  séance, programme, exercice ouvert, progrès (bilan, séances, exercices), profil, générateur, séance en cours.
- `mobile` : iPhone 13 et iPad Mini portrait, pages entières. `ordi` : 1440×900 et 1024×768.
- Échelle `1` pour regarder soi-même, `2` pour ce qu'on montre à l'utilisateur ou au README.
- Il sort en erreur si une page a levé une erreur JavaScript.
- Mettre les captures de travail dans le dossier scratchpad de la session, pas dans le dépôt.
- Pour un écran qui n'est pas dans la liste, ajouter une entrée à `SCREENS` dans le script.

## Prouver que le mobile n'a pas bougé

Avant de committer un changement destiné à l'ordinateur (ou l'inverse), avec les changements non committés :

```bash
.claude/skills/captures-ecran/scripts/comparer-mobile.sh <dossier-scratchpad>
```

Il fait `git stash`, capture, `git stash pop`, capture, et compare octet par octet.
Attendu : `0 capture(s) différente(s)`. Une différence voulue (on a modifié le mobile) se regarde
alors à l'œil dans `avant/` et `apres/`. Si le `stash pop` échoue, le dire et récupérer avec
`git stash list` : ne jamais perdre le travail.

## Regarder, puis mesurer

Une capture se lit avec l'outil Read. Mais **mesurer l'élément lui-même, pas son conteneur** :
le bug des cases d'assiduité géantes (~400 px) a été « corrigé » une première fois en vérifiant la
largeur des colonnes de la grille, alors que les cases débordaient. Exemple de mesure :

```js
await p.evaluate(() => { const r = document.querySelector('.heat-cell').getBoundingClientRect(); return [r.width, r.height]; });
```

À vérifier à chaque changement d'interface :
- aucun défilement horizontal (`document.documentElement.scrollWidth <= innerWidth`) aux largeurs
  375, 768, 1024, 1440 ;
- grilles avec `aspect-ratio` : la taille réelle des éléments, aux largeurs extrêmes (1024 et 2560) ;
- SVG agrandis (graphiques) : leurs textes ne doivent pas grossir avec le dessin — donner un
  `viewBox` plus large sur ordinateur (voir `LineChart`, prop `wide`) ;
- le jaune reste rare : une ligne « maintenant » et une action par écran.

Ce qui doit durer devient un test dans `tests/e2e/run.cjs` (ex. le test « ordinateur : mise en page
large » vérifie la navigation latérale, les séances en colonnes et la taille des cases d'assiduité).

## Captures du README

`docs/screenshots/` contient seance.png, serie.png, progression.png, bilan.png (iPhone, moitié de
la résolution native). Les régénérer quand l'écran correspondant change visiblement, avec des
données réalistes, et garder les textes alternatifs du README exacts.

## Montrer à l'utilisateur

Envoyer 3 à 5 captures à l'échelle 2 avec SendUserFile (pas toutes), et dire en une phrase ce
que chacune montre.
