# Muscu Log

Application web (PWA) pour suivre ses séances de musculation, avec **progression automatique**.
Elle s'installe sur l'écran d'accueil du téléphone et fonctionne **hors-ligne**.
Les données sont enregistrées dans une **base de données PostgreSQL (Supabase)** et synchronisées entre tes appareils.
Sans connexion, tout est gardé sur le téléphone puis envoyé dès que le réseau revient.

## Fonctionnalités

- **Programme** : séances (A, B, …) qui tournent dans l'ordre. Pour chaque exercice : séries, fourchette de reps, RIR cible, incrément, charge de départ, temps de repos, muscles travaillés, consigne, et **supersets** (enchaînement sans pause, repos après le tour).
- **Mode science-based** (voir `science.js` et l'écran « Comment ça marche ? » dans l'app) :
  - **RIR** noté à chaque série (répétitions en réserve — Zourdos 2016, Helms 2016) ;
  - **charge calculée** depuis le 1RM estimé `charge × (1 + (reps + RIR) / 30)` lissé sur 3 séances ;
  - **ajustement en direct** si une série est beaucoup plus facile ou plus dure que prévu ;
  - **volume hebdomadaire par muscle** comparé à la zone 10–20 séries (Schoenfeld 2017, Pelland 2024) ;
  - **analyse du programme** : volume, fréquence, repos, fourchettes de reps selon l'objectif (muscle / force) ;
  - **détection de fatigue et de plateaux**, avec **décharge** proposée (Bell 2023) ;
  - bouton **« Pourquoi ? »** sur chaque recommandation, avec les études sources.
- Mode **classique** disponible (double progression à incrément fixe).
- **Mes programmes** : plusieurs programmes enregistrés, création manuelle, duplication. L'historique suit les exercices par nom d'un programme à l'autre.
- **Générateur de programmes** (`generator.js`) : objectif (hypertrophie, force, les deux, forme), 2–6 jours, durée, niveau, matériel, cible de volume, muscles prioritaires. Il choisit un split avec chaque muscle ~2×/semaine, des fourchettes adaptées à l'objectif et des exercices récents en position étirée (leg curl assis, extension triceps au-dessus de la tête, partielles allongées…), puis équilibre le volume et cale la durée. Chaque choix est expliqué avec ses sources.
- **Cible de volume réglable** : efficace (5–10), optimale (10–20) ou élevée (15–24) séries dures / muscle / semaine.
- **Coach automatique** :
  - **plateaux** traités tout seuls : nouvelle fourchette de reps (charge recalculée depuis le 1RM), puis variante si besoin, avec explication et bouton « Annuler » ;
  - **reprise après une pause** : charges allégées selon la durée d'arrêt (Bosquet 2013) ;
  - **⇄ remplacement en séance** (machine occupée, douleur, envie de changer) ; douleur signalée 2 fois → exercice remplacé dans le programme.
- **Dernière série à l'échec** (jamais / isolation / tout) gérée comme volontaire, et **calibration du RIR** : l'app mesure ton biais d'estimation et corrige ses calculs (Halperin 2022).
- **Exercices lestés** : le poids de corps est pris en compte (tractions, dips, pompes) dans les calculs, records et objectifs.
- **Log de séance** : charges et reps pré-remplies avec l'objectif du jour. On valide chaque série d'un tap.
- **Progression automatique (double progression)** :
  - toutes les séries au **haut** de la fourchette → **+ incrément** de charge, retour au bas de la fourchette ;
  - dans la fourchette → même charge, **+1 rep** par série ;
  - sous le bas de la fourchette → même charge, on retente ;
  - **N échecs d'affilée** à la même charge → **deload** automatique (−10 % par défaut).
- **Minuteur de repos** qui se lance tout seul après chaque série (son + vibration).
- **Records personnels** détectés en direct (1RM estimé, formule d'Epley).
- **Échauffement suggéré** et **calculateur de disques** (« par côté : 20 + 5 »).
- **Historique** des séances et **graphique de progression** par exercice.
- **Stats** : assiduité sur 12 semaines, semaines d'affilée, volume hebdomadaire.
- **Compte + base de données** : séances, programme et réglages sauvegardés en ligne, synchronisés entre appareils (mode hors-ligne avec file d'attente).
- **Export / import** d'un fichier JSON (copie de sécurité).
- Notes de séance, thème clair/sombre automatique.

## Brancher la base de données (Supabase, gratuit)

1. Crée un compte sur https://supabase.com puis **New project** (région Europe, ex. Paris ou Frankfurt).
2. **SQL Editor → New query** : colle le contenu de [`supabase/schema.sql`](supabase/schema.sql) puis **Run**.
   Ça crée les tables `profiles` (programme + réglages) et `sessions` (séances), protégées par des règles
   *Row Level Security* : chaque utilisateur ne voit que ses propres données.
3. **Authentication → URL Configuration** : mets l'adresse GitHub Pages de l'app dans **Site URL**
   (ex. `https://enricsio.github.io/Muscule-Tracker/`), pour que les liens reçus par email (confirmation, mot de passe oublié) ramènent dans l'app.
4. **Project Settings → API** : copie la **Project URL** et la clé **anon / publishable** dans [`config.js`](config.js).
   Cette clé est faite pour être publique ; la sécurité repose sur les règles RLS.

Sans configuration, l'app fonctionne quand même, avec les données uniquement sur l'appareil.

Les données sont consultables dans Supabase : **Table Editor**, ou en SQL, par exemple :

```sql
-- Toutes les séries de squat
select s.started_at, e->>'name' as exercice, set->>'weight' as kg, set->>'reps' as reps
from sessions s, jsonb_array_elements(s.entries) e, jsonb_array_elements(e->'sets') set
where e->>'name' ilike 'squat' order by s.started_at;
```

## Structure du code

| Fichier | Rôle |
|---|---|
| `science.js` | Moteur de recommandation (fonctions pures) : RIR, 1RM, progression, volume, fatigue, références |
| `generator.js` | Générateur de programmes et base d'exercices |
| `core.js` | État de l'app, séance en cours, coach automatique, minuteur |
| `views.js` | Écrans (HTML) |
| `app.js` | Événements et démarrage |
| `sync.js` | Synchronisation Supabase (offline-first) |

## Tests

```bash
npm test        # tests unitaires du moteur et du générateur (Node, sans dépendance)
npm run e2e     # parcours complets dans un navigateur (nécessite Playwright + Chromium)
```

Les tests unitaires tournent automatiquement sur GitHub (Actions) à chaque push.

## Lancer en local

```bash
python3 -m http.server 8000
```

Puis ouvrir http://localhost:8000.

## Mettre en ligne (GitHub Pages)

Dans le dépôt GitHub : **Settings → Pages → Source : Deploy from a branch → `main` / `(root)`**.
L'app est ensuite disponible sur `https://<utilisateur>.github.io/<depot>/`.
Sur le téléphone : ouvrir l'adresse, puis **Partager → « Sur l'écran d'accueil »** (iPhone) ou **⋮ → « Installer l'application »** (Android).

Après une modification, incrémenter `CACHE` dans `sw.js` pour que les téléphones récupèrent la nouvelle version.
