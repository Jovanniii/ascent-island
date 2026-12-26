# Ascent · l'île vivante

Habitudes, tâches et objectifs, mis en scène sur une île montagneuse vivante.
Application personnelle, installable sur téléphone (PWA).

En ligne : https://jovanniii.github.io/ascent-island/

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

## Organisation

- `src/engine/` : logique métier pure, testée, sans interface.
- `src/ui/` : interface React.
- `.claude/skills/` : skills partagés par les sessions Claude Code (agent-browser, find-skills).
- `docs/journal-decisions.md` : décisions et raisons.
