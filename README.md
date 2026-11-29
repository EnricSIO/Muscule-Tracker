# Muscu Log

Application web (PWA) pour suivre ses séances de musculation, avec **progression automatique**.
Elle s'installe sur l'écran d'accueil du téléphone et fonctionne **hors-ligne**.
Pas de compte ni de serveur : les données restent sur l'appareil.

## Fonctionnalités

- **Programme** : séances (A, B, …) qui tournent dans l'ordre. Pour chaque exercice : séries, fourchette de reps, incrément de charge, charge de départ, temps de repos.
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
- **Sauvegarde** : export / import d'un fichier JSON (aussi pour changer de téléphone).
- Notes de séance, thème clair/sombre automatique.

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
