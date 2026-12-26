# Ascent · l'île vivante

## Contexte
Application personnelle de Victor : habitudes, tâches et objectifs, mis en scène sur une île
montagneuse en 3D, vivante, à la RimWorld. Projet de portfolio product manager.
Ce dépôt remplace `Jovanniii/ascent-habits` (ancienne appli, qui reste en ligne en attendant).

Concept validé et intégré (prototype « l'île vivante », 26 décembre 2026) :
- **Habitudes sans fin** : chaque habitude est un habitant de l'île (fermier, boulanger, skieur…).
  Il prospère si Victor est régulier et va de plus en plus mal sinon. La vie est dure : un habitant
  peut mourir. Les réglages permettent de faire revenir un habitant et de mettre une activité en pause.
  Les habitudes hebdomadaires sont de grosses quêtes visibles dans le monde.
- **Objectifs** : des grimpeurs à personnalités différentes qui accompagnent Victor, partent une fois
  l'objectif atteint puis reviennent de temps en temps, avec un musée de leur histoire.
- **Tâches** : des moutons égarés à ramener ; un orage (silencieux) si c'est urgent.
- Journée complète et flamme de régularité conservées, en bonus (événements, petites améliorations).
- Boutique mixte : des améliorations automatiques, d'autres achetées.

## Stack
React + TypeScript + Vite, PWA installable, tests Vitest, déploiement automatique sur GitHub Pages
depuis `main` (https://jovanniii.github.io/ascent-island/).
L'île est en Three.js (`src/scene/`). À venir : Supabase (projet
« Jovanniii's Project ») pour le compte, la synchronisation et l'accès de l'agent IA de Victor,
qui lira et écrira les données et écrira les histoires des habitants. L'appli doit continuer
à marcher hors ligne.

## Architecture
- `src/engine/` : logique métier pure et testée (dates, vie des habitants, progression…).
  Aucune dépendance à React, à Three.js, au stockage ni aux API du navigateur (règle ESLint).
- `src/ui/` : interface React. Les commandes (`src/ui/commands.ts`) combinent une action du moteur et ce qui se voit sur l'île.
- `src/scene/` : île 3D en JavaScript repris du prototype (`island.js` : décor et entités ; `runtime.js` : rendu,
  caméra, toucher), interface typée dans `runtime.d.ts`. Aucune règle métier ici.
- `src/storage/` : `Store` (load, save, subscribe) ; `src/sync/` et `src/ui/sync/` : synchronisation Supabase et agent.
- Modèle de données : `src/engine/model.ts` (`AppData`, `schemaVersion`). Toute action passe par `src/engine/actions.ts`.

## Règles de travail
- Parler et commenter en français ; noms de code en anglais.
- Petites itérations : une fonctionnalité par branche, commits clairs, pull request à chaque étape.
- Interface mobile d'abord, accessible (contrastes, tailles tactiles, option pour réduire les animations).
- Avant tout gros changement, proposer un plan et attendre la validation de Victor.
- S'arrêter et demander pour : schéma de données ou Supabase, suppression d'une fonctionnalité,
  dépendance lourde, tout ce qui touche à la vie privée. Ne jamais toucher au projet Supabase
  « prochain-depart ».
- Décisions consignées dans `docs/journal-decisions.md` (décision, alternatives écartées, raison).
- Avant d'ouvrir une PR : `npm run lint`, `npm run typecheck`, `npm run test:coverage`, `npm run build` au vert.
- Chaque PR contient : résumé, décisions prises, points à confirmer, façon de tester sur téléphone.

## Skills du dépôt (`.claude/skills`)
- **agent-browser** : ouvrir l'appli dans un navigateur, cliquer, faire des captures, chercher des bugs.
  Le CLI est installé au démarrage de session par `.claude/hooks/install-agent-browser.sh`.
  Commencer par `agent-browser skills get core`. Pour tester : `npm run build && npx vite preview`,
  puis ouvrir `http://localhost:4173/ascent-island/`.
- **find-skills** : chercher d'autres skills (`npx skills find …`). Ne jamais en installer un sans
  l'accord explicite de Victor.
- Versions figées dans `skills-lock.json` ; mise à jour avec `npx skills update` (avec l'accord de Victor).
