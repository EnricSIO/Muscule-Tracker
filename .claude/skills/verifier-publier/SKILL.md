---
name: verifier-publier
description: Vérifie et publie une modification de Muscu Log (types, tests unitaires, évaluation du générateur, tests de bout en bout, commit, push sur main, attente de la CI et du déploiement GitHub Pages). À utiliser dès qu'un changement est fini et doit partir en ligne, ou quand l'utilisateur demande de « pousser », « publier », « mettre en ligne ».
---

# Vérifier et publier

Le push sur `main` est autorisé par l'utilisateur pour du travail fini. Il déclenche deux workflows :
« Tests » (types, unitaires, évaluation) et « Déploiement (GitHub Pages) » vers
https://enricsio.github.io/Muscule-Tracker/.

## 1. Vérifier, dans cet ordre (le moins cher d'abord)

```bash
npx tsc --noEmit -p .
npm test
npm run eval      # seulement si src/engine/ ou evals/ a changé (~35 s)
npm run e2e       # compile puis lance Chromium (~2-3 min)
```

- `npm run e2e` affiche `Tous les tests de bout en bout passent ✅` ou `N test(s) en échec`.
  Pour lire l'erreur : `npm run e2e 2>&1 | grep -A8 "✘"`.
- **Test instable connu** : « séance complète : saisie, suggestion, superset alterné, résumé »
  échoue parfois sans cause. Relancer une fois avant de chercher ; s'il repasse sans changement,
  le dire à l'utilisateur comme instable, ne pas le cacher.
- Un échec de `npm run eval` = régression du générateur : voir le skill `ameliorer-generateur`.
  Ne jamais régénérer la référence pour faire passer la CI.
- Si l'interface a changé : contrôler le rendu avec le skill `captures-ecran`
  (le mobile ne doit pas bouger quand on travaille sur l'ordinateur, et inversement).

## 2. Committer

- Message en français, première ligne courte qui dit ce que l'utilisateur gagne, puis le détail.
- Toujours terminer par les lignes d'attribution données par le système dans la conversation
  (Co-Authored-By et Claude-Session). Aucun identifiant de modèle dans le message ni dans le code.
- Ne jamais committer de clé secrète : seule la clé publique (anon / publishable) Supabase est
  dans `src/config.ts`. Ne jamais demander ni accepter la clé service_role.
- Supprimer avant le commit les fichiers de debug temporaires (ex. `evals/generator/dbg.eval.ts`).

```bash
git add -A && git commit -q -F - <<'MSG'
Titre court

Détail.

<lignes d'attribution>
MSG
git push -q origin main
```

Le remote répond « This repository moved » : c'est une redirection inoffensive.

## 3. Attendre la CI du bon commit

`sleep` au premier plan est bloqué dans cet environnement, et `gh run list` montre d'abord les
runs du commit **précédent** tant que les nouveaux n'ont pas démarré (erreur déjà commise :
annoncer un succès qui concernait l'ancien commit). Utiliser le script, qui attend les 2 runs
du commit HEAD :

```bash
.claude/skills/verifier-publier/scripts/attendre-ci.sh
```

Il affiche `nom  conclusion  sha` pour chaque workflow et sort en erreur si l'un n'est pas `success`.
En cas d'échec : `gh run view <id> --log-failed | tail -50`.

## 4. Rendre compte

En français, en tutoyant : ce qui a changé pour l'utilisateur, ce qui a été vérifié (et ce qui ne
l'a pas été), tests instables rencontrés, puis « c'est en ligne » seulement si les deux runs sont verts.

## Pièges de l'environnement

- `enricsio.github.io` n'est pas joignable depuis la session (proxy) : tester sur
  `npx vite preview` en local, pas sur le site en ligne.
- Un `vite preview` lancé à la main occupe un port : les e2e prennent un port aléatoire (4300-4800),
  laisser le 4173 aux contrôles manuels.
- Les écritures de réglages du dépôt GitHub (description, topics) sont refusées par le proxy :
  donner le texte à l'utilisateur pour qu'il le colle lui-même.
