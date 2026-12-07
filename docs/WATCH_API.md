# API montre (Garmin Connect IQ) — v1

> Contrat entre Muscule-Tracker (ce repo) et l'app montre « Application Garmin » (dossier séparé).
> Statut : **validé v1**, implémenté côté serveur (branche `watch-api`, puis main). Toute évolution incompatible = `v: 2`.
>
> URL : `https://zqjteutvdozplyrgnlfn.supabase.co/functions/v1/watch` (`/plan`, `/session`).

## Répartition

- **Muscule-Tracker** : cibles en fonctions pures (`src/engine/`), `processSession` pur, migrations
  `supabase/migrations/`, colonne `sessions.source`, table `watch_tokens`, Edge Function `watch`,
  bouton « Associer ma montre ».
- **App montre** : tout le code Connect IQ (Forerunner 255), hors de ce repo.

## Principes

- Unités : **kg** ; dates en **millisecondes epoch UTC** ; identifiants = chaînes.
- La montre n'a **aucune logique de progression** : charge, reps et RIR visés sont calculés côté
  serveur avec le même code que l'app.
- Une séance montre devient une ligne de `sessions` avec `source = 'watch'` (`'app'` par défaut),
  visible et modifiable dans l'app. L'app lui applique `processSession` (records, coach, plateaux)
  à la synchro suivante.
- `POST /session` est **idempotent** sur `id` : la montre peut renvoyer après une coupure.
- La montre n'a **jamais** de clé `service_role` ni de clé Supabase utilisateur : seulement son jeton.

## Authentification

1. Dans l'app : Profil › « Associer ma montre » → génère un jeton (32 octets aléatoires, base64url,
   préfixe `mt_`), **affiché une seule fois**, à copier dans les réglages de l'app montre
   (Garmin Connect › appareil › Connect IQ › Muscu › Paramètres). Bouton « Révoquer ».
2. Le serveur ne garde que `sha256(jeton)` dans `watch_tokens (user_id, token_hash, created_at, last_used_at)`.
   Un nouveau jeton remplace l'ancien (un seul par utilisateur en v1).
3. Toutes les requêtes : `Authorization: Bearer <jeton>`. La fonction est déployée sans vérification JWT
   (`verify_jwt = false`) : le header `apikey` n'est **pas** nécessaire (accepté s'il est envoyé).
4. Réglages Connect IQ conseillés : `token` (libellé « Jeton », seul réglage que l'utilisateur remplit) ;
   `apiUrl` avec l'URL ci-dessus par défaut. L'app montre s'appelle « Muscu » dans Garmin Connect
   (c'est le chemin indiqué dans l'app : ta montre › Activités et applications › Muscu › Paramètres).

## Endpoints (Edge Function `watch`)

| Méthode | Chemin     | Corps          | Réponse                       |
|---------|------------|----------------|-------------------------------|
| GET     | `/plan`    | —              | `WatchPlan`                   |
| POST    | `/session` | `WatchSession` | `{ "ok": true, "next": WatchPlan }` |

Erreurs : `401` jeton invalide ou révoqué ; `404` aucun programme ; `422` séance invalide ;
corps `{ "error": "<code>" }`. Réponse `/plan` < 8 Ko (noms tronqués à 24 caractères si besoin).

## WatchPlan v1 (`GET /plan`)

```json
{
  "v": 1,
  "gen": 1733580000000,
  "dayId": "d1",
  "dayName": "Push",
  "deload": false,
  "ex": [
    {
      "id": "e1",
      "n": "Développé couché",
      "bw": false,
      "inc": 2.5,
      "rest": 150,
      "ss": null,
      "sets": [ { "w": 80, "r": 8, "rir": 2 }, { "w": 80, "r": 8, "rir": 2 } ],
      "msg": "↑ +2,5 kg"
    }
  ]
}
```

| Champ  | Sens |
|--------|------|
| `gen`  | date de calcul ; la montre peut afficher « plan du … » |
| `bw`   | exercice au poids du corps : `w` = **lest ajouté** (0 = sans lest) |
| `inc`  | pas des boutons +/- de charge (kg) |
| `rest` | repos en secondes après chaque série (dans un superset : après l'exercice) |
| `ss`   | lettre de superset (`"A"`, `"B"`…) ou `null` ; deux exercices consécutifs de même lettre s'alternent |
| `sets` | une ligne par série de travail ; `rir` = reps en réserve visées |
| `msg`  | verdict court du coach (≤ 20 car.), facultatif |

Échauffement : **hors v1** (la montre peut le calculer elle-même à partir de `w` si besoin).

## WatchSession v1 (`POST /session`)

```json
{
  "v": 1,
  "id": "w-1733580000000",
  "dayId": "d1",
  "dayName": "Push",
  "start": 1733580000000,
  "end": 1733583600000,
  "hr": { "avg": 128, "max": 171 },
  "entries": [
    { "exId": "e1", "name": "Développé couché",
      "sets": [ { "weight": 80, "reps": 8, "rir": 2 } ] }
  ]
}
```

- `entries` reprend exactement `Entry` / `SetLog` de `sessions.entries` (`weight` = lest si `bw`).
- `rir` facultatif par série ; absent → le serveur ne suppose rien (la série compte, sans RIR).
- Exercice non fait : absent ou `sets` vide. `hr` facultatif (stocké, non utilisé en v1).
- `id` : préfixe `w-` + epoch ms du début ; une deuxième requête avec le même `id` ne crée rien.

## Côté serveur (implémentation)

- `src/engine/coach.ts` : cibles, records, décharge, plateaux en fonctions pures sur `{ program, sessions, settings, now }`
  (l'app et le serveur utilisent le même code).
- `src/engine/watch.ts` : `buildWatchPlan`, `validateWatchSession`, `fromWatch`, `catchUp`, conversions de lignes.
- `supabase/functions/watch/index.ts` : l'Edge Function ; `engine.js` à côté est **généré** (`npm run build:watch`,
  vérifié par la CI).
- `supabase/migrations/` : `sessions.source`, `sessions.hr`, `sessions.deload`, table `watch_tokens` (RLS).
- Séance reçue : enregistrée avec ses records et `source = 'watch'`. La décharge et les plateaux sont appliqués
  par l'app à la synchro suivante (une seule fois, `settings.watchApplied`) ; en attendant, le serveur les
  simule en mémoire pour que `next` soit déjà juste.
- Limite connue : les semaines de cycle sont calculées en UTC côté serveur (décalage de quelques heures possible
  le lundi par rapport à l'app).

## Déploiement

Automatique par `.github/workflows/supabase.yml` quand `supabase/` change sur main, si les secrets GitHub
`SUPABASE_ACCESS_TOKEN` et `SUPABASE_DB_PASSWORD` existent. Sinon, à la main :

```bash
supabase link --project-ref zqjteutvdozplyrgnlfn
supabase db push
supabase functions deploy watch --no-verify-jwt
```
