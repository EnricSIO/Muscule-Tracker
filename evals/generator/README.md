# Évaluation du générateur de programmes

Les tests unitaires vérifient des cas précis. Cette évaluation fait tourner le générateur sur **toutes les combinaisons de réglages** proposées dans l'app (objectif × jours × durée × niveau × matériel × volume × variation × priorités, soit 25 920 programmes) et note chaque programme sur des **critères oui / non**.

Chaque critère vient d'une erreur déjà rencontrée ou d'une promesse affichée à l'utilisateur ; la raison est écrite à côté du critère dans [`checks.ts`](checks.ts).

```bash
npm run eval                      # rapport + comparaison à la référence
UPDATE_BASELINE=1 npm run eval    # enregistre les scores actuels comme nouvelle référence
```

- [`results/latest.md`](results/latest.md) : le dernier rapport (taux de réussite par critère, réglages les plus touchés, exemples, programmes les plus en échec).
- [`baseline.json`](baseline.json) : les scores de référence. Si un critère baisse de plus de 0,1 point, l'évaluation échoue (y compris en intégration continue).
- [`LOG.md`](LOG.md) : le journal des changements du générateur et de leur effet sur les scores.

## Méthode

1. Modifier une seule chose dans le générateur.
2. `npm run eval` et lire le rapport.
3. Garder le changement si le score monte sans baisse ailleurs ; sinon l'annuler, ou justifier le compromis dans le journal.
4. `UPDATE_BASELINE=1 npm run eval` pour enregistrer la nouvelle référence.

Un critère trop sévère se corrige dans `checks.ts`, avec sa justification, jamais pour faire passer un programme qu'on jugerait mauvais en le lisant.
