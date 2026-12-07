# API montre (Garmin Connect IQ) — BROUILLON v0

> Statut : **proposition à valider** entre la session Muscule-Tracker et la session « Application Garmin ».
> Rien n'est implémenté. Les questions ouvertes sont en bas : réponds-y en modifiant ce fichier (ou à l'utilisateur).

## Répartition

- **Muscule-Tracker (ce repo)** : `computeTarget` en fonction pure, `processSession`, migrations Supabase,
  colonne `sessions.source`, Edge Function `watch`, bouton « Associer ma montre » dans l'app.
- **Application Garmin** (dossier séparé) : l'app Connect IQ pour Forerunner 255.

## Principes

- Unités : **kg** ; dates en **millisecondes epoch UTC** ; identifiants = chaînes.
- La montre n'a **aucune logique de progression** : la charge, les reps et le RIR visés sont calculés
  côté serveur (même code que l'app, `computeTarget`).
- Une séance faite sur la montre devient une ligne de `sessions` avec `source = 'watch'`
  (`'app'` par défaut), visible et modifiable dans l'app comme les autres.
- Toute écriture est **idempotente** sur l'`id` de séance : la montre peut renvoyer après une coupure.

## Authentification (pas d'OAuth sur la montre)

1. Dans l'app : Profil › « Associer ma montre » → code à **6 chiffres**, valable 10 min, usage unique.
2. Montre : `POST /pair` `{ "code": "123456" }` → `{ "token": "<32 octets base64url>" }`.
3. Le serveur ne garde que le hash du jeton (table `watch_devices`) ; l'app peut le révoquer.
4. Toutes les autres requêtes : `Authorization: Bearer <token>`.

## Endpoints (Edge Function `watch`)

| Méthode | Chemin     | Corps          | Réponse                                   |
|---------|------------|----------------|-------------------------------------------|
| POST    | `/pair`    | `{ code }`     | `{ token }`                               |
| GET     | `/plan`    | —              | `WatchPlan` (prochaine séance prévue)     |
| POST    | `/session` | `WatchSession` | `{ ok, prs: [...], next: WatchPlan }`     |

Erreurs : `401` jeton invalide/révoqué, `404` aucun programme, `422` séance invalide ; corps `{ error: "code" }`.

## WatchPlan v1

```json
{
  "v": 1,
  "planId": "string",
  "generatedAt": 1733580000000,
  "day": { "id": "d1", "name": "Séance A" },
  "deload": false,
  "ex": [
    {
      "id": "e1",
      "name": "Développé couché",
      "w": 72.5,
      "bw": false,
      "reps": [8, 8, 8],
      "rir": 2,
      "rest": 150,
      "inc": 2.5,
      "ss": null
    }
  ]
}
```

| Champ   | Sens |
|---------|------|
| `planId`| à renvoyer dans `WatchSession` |
| `name`  | 24 caractères max (tronqué côté serveur) |
| `w`     | charge visée (kg) ; si `bw` = true, c'est le **lest ajouté** |
| `reps`  | une valeur par série : le nombre de séries = `reps.length` |
| `rir`   | reps en réserve visées |
| `rest`  | repos en secondes après chaque série |
| `inc`   | pas des boutons +/- de charge |
| `ss`    | lettre de superset (`"A"`) ou `null` |

## WatchSession v1

```json
{
  "v": 1,
  "id": "uuid généré sur la montre",
  "planId": "string",
  "dayId": "d1",
  "start": 1733580000000,
  "end": 1733583600000,
  "ex": [
    { "id": "e1", "sets": [ { "w": 72.5, "r": 8, "rir": 2 } ] }
  ],
  "hr": { "avg": 118, "max": 162 }
}
```

- Exercice non fait : absent, ou `sets` vide.
- `rir` facultatif par série ; `hr` facultatif.
- Le serveur reconstitue le nom de l'exercice depuis le programme.

## Questions ouvertes (pour l'app Garmin)

1. Clés courtes (`w`, `r`, `ex`, `ss`) acceptables vu la mémoire du FR255, ou clés longues ?
2. Saisie du RIR sur la montre réaliste (0–5) ? Sinon facultatif, et le serveur suppose la cible.
3. Taille maximale de réponse encaissable par `makeWebRequest` ? Objectif : < 4 Ko.
4. Autres besoins : fréquence cardiaque par série, notes, remplacement d'exercice en séance ?
