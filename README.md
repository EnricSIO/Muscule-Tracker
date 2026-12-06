# Muscu Log

[![Tests](https://github.com/EnricSIO/Muscule-Tracker/actions/workflows/tests.yml/badge.svg)](https://github.com/EnricSIO/Muscule-Tracker/actions/workflows/tests.yml)
[![Déploiement](https://github.com/EnricSIO/Muscule-Tracker/actions/workflows/deploy.yml/badge.svg)](https://github.com/EnricSIO/Muscule-Tracker/actions/workflows/deploy.yml)

**Un coach de musculation dans la poche, qui décide des charges à partir des études scientifiques.**
Application web installable (PWA), en français, qui marche hors connexion et se synchronise entre appareils.

**→ [Essayer l'app](https://enricsio.github.io/Muscule-Tracker/)** (sans compte : les données restent sur l'appareil)

<p>
  <img src="docs/screenshots/seance.png" width="200" alt="Écran Séance : la séance du jour avec la charge et les séries de chaque exercice">
  <img src="docs/screenshots/serie.png" width="200" alt="Séance en cours : saisie de la série, minuteur de repos, reps en réserve">
  <img src="docs/screenshots/progression.png" width="200" alt="Courbe de progression du 1RM estimé au développé couché">
  <img src="docs/screenshots/bilan.png" width="200" alt="Bilan de la semaine avec conseils sourcés">
</p>

## Le problème

En salle, la question revient à chaque séance : *quelle charge, combien de répétitions, combien de séries ?*
Les applications de suivi enregistrent ce qu'on fait, mais laissent ces décisions à l'utilisateur.
Muscu Log les prend à sa place, explique pourquoi, et cite l'étude qui le justifie.

## Ce que fait l'app

- **Prescrit la séance du jour** : charge, séries et répétitions de chaque exercice, calculées depuis le 1RM estimé et l'effort ressenti (RIR, répétitions en réserve).
- **S'ajuste en direct** : si une série est bien plus facile ou plus dure que prévu, les suivantes sont recalculées.
- **Gère la progression sur la durée** : double progression, détection des plateaux, décharge quand la fatigue s'accumule, reprise allégée après une pause, cycles par blocs ou ondulatoires (optionnels).
- **Génère un programme complet** selon l'objectif (muscle, force, les deux, forme), les jours disponibles, la durée, le niveau et le matériel. Le volume par muscle est équilibré et la durée des séances respectée.
- **Explique chaque décision** : un bouton « Pourquoi ? » sur chaque recommandation, et une page qui détaille la méthode avec plus de 60 références.
- **Motive** : paliers à franchir, records détectés en direct, comparaison sur 30 jours, progression depuis le début.

## Points techniques notables

- **Moteur de recommandation en fonctions pures** (`src/engine/`), sans dépendance à l'interface, entièrement testé. Chaque règle renvoie sa décision, un message lisible et ses sources.
- **Hors ligne d'abord** : l'app fonctionne sans réseau (service worker). Les séances sont enregistrées localement puis envoyées à Supabase dès que le réseau revient, via une file d'attente.
- **Sécurité des données** : PostgreSQL (Supabase) avec *Row Level Security*, chaque utilisateur n'accède qu'à ses propres lignes. Seule la clé publique est dans le code.
- **Migrations de données** : les données des anciennes versions sont converties au chargement, sans perte (programmes, notes d'exercices, réglages).
- **Évaluation du générateur** ([`evals/generator`](evals/generator)) : 25 920 programmes générés, un par combinaison de réglages, sont notés sur 19 critères oui / non. Un critère qui baisse bloque l'intégration continue, et un [journal](evals/generator/LOG.md) trace l'effet de chaque changement.
- **Algorithmes justifiés** : chaque constante est reliée à une étude dans [`docs/ETUDES.md`](docs/ETUDES.md). Exemple : le 1RM est estimé par `charge × (1 + (reps + RIR) / k)`, avec k = 35, ajusté sur une méta-analyse de 269 études.
- **Interface conçue avec un système de design** documenté ([`DESIGN.md`](DESIGN.md)) : grandes cibles tactiles pour la salle, contraste élevé, mouvements réduits si le système le demande.
- **Intégration et déploiement continus** : à chaque push, GitHub Actions vérifie les types et lance les tests. Sur `main`, l'app est compilée et publiée sur GitHub Pages.

## Stack

TypeScript · React 19 · Vite · vite-plugin-pwa · Supabase (PostgreSQL, Auth) · Vitest · Playwright · GitHub Actions

| Dossier | Rôle |
|---|---|
| `src/engine/` | Moteur pur : science de l'entraînement, générateur de programmes, cycles, progrès |
| `src/state/` | État de l'app, logique de séance, coach automatique, migrations |
| `src/sync/` | Synchronisation Supabase hors ligne d'abord |
| `src/views/` | Écrans React |
| `tests/unit/` | Tests unitaires du moteur (Vitest) |
| `tests/e2e/` | Parcours complets dans un vrai navigateur (Playwright) |
| `evals/generator/` | Évaluation du générateur : critères, rapport, référence, journal |
| `supabase/schema.sql` | Schéma de la base et règles d'accès |

## Lancer le projet

```bash
npm install
npm run dev        # serveur de développement
npm test           # tests unitaires
npm run typecheck  # vérification des types
npm run eval       # évaluation du générateur sur toutes les combinaisons de réglages
npm run e2e        # compile puis teste les parcours complets dans Chromium
```

Sans configuration, l'app fonctionne avec les données uniquement sur l'appareil.

<details>
<summary>Brancher sa propre base Supabase</summary>

1. Crée un projet sur https://supabase.com (région Europe).
2. **SQL Editor** : exécute [`supabase/schema.sql`](supabase/schema.sql). Ça crée les tables `profiles` et `sessions`, protégées par des règles RLS.
3. **Authentication → URL Configuration** : mets l'adresse de l'app dans **Site URL**, pour que les liens reçus par email ramènent dans l'app.
4. **Project Settings → API** : copie la **Project URL** et la clé **anon / publishable** dans [`src/config.ts`](src/config.ts). Cette clé est faite pour être publique : la sécurité repose sur les règles RLS.

</details>

<details>
<summary>Installer l'app sur son téléphone</summary>

Ouvre [l'app](https://enricsio.github.io/Muscule-Tracker/), puis **Partager → « Sur l'écran d'accueil »** (iPhone) ou **⋮ → « Installer l'application »** (Android).
Les mises à jour arrivent automatiquement.

</details>
