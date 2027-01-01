# Ascent · l'île vivante

Habitudes, tâches et objectifs, mis en scène sur une île montagneuse vivante.
Application personnelle, installable sur téléphone (PWA).

En ligne : https://jovanniii.github.io/ascent-island/

## Utiliser

- Chaque habitude fait vivre un habitant (fermier, boulangère, skieur, pêcheur, apicultrice, jardinière), à son rythme
  (de 1 à 7 fois par semaine). Régulier, il prospère ; irrégulier, il décline et peut disparaître.
- Chaque objectif est une cordée menée par un grimpeur, en 4 étapes, avec des récompenses à choisir.
- Chaque tâche est un mouton égaré ; un orage silencieux si elle est urgente.
- Démonstration : https://jovanniii.github.io/ascent-island/?demo (une île à part, avec des boutons pour faire passer le temps).

## Démarrer

```bash
npm install
npm run dev
```

## Vérifier

```bash
npm run lint
npm run typecheck
npm run test:coverage
npm run build
```

Chaque push sur `main` est testé puis publié sur GitHub Pages.
La dernière ligne de `.github/mise-a-jour.txt` dit à Victor ce que la version apporte : en ajouter une à chaque changement visible.

## Organisation

- `src/engine/` : logique métier pure, testée, sans interface (modèle de données, habitants, flamme,
  chronique, actions).
- `src/scene/` : l'île en 3D (Three.js), reprise du prototype validé.
- `src/storage/` : stockage local derrière une interface (`Store`), où viendra se brancher la synchronisation.
- `src/ui/` : interface React (tableau de bord, feuilles, formulaires).
- `.claude/skills/` : skills partagés par les sessions Claude Code (agent-browser, find-skills).
- `docs/journal-decisions.md` : décisions et raisons.
