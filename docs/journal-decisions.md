# Journal des décisions

Chaque entrée : décision, alternatives écartées, raison. Identifiants jamais renumérotés.

## B-D1 · Base reprise d'ascent-habits, sans son code métier
- **Décision** : nouvelle base React 19 + TypeScript + Vite + PWA + Vitest, mêmes réglages stricts
  qu'ascent-habits. Seul `src/engine/dates.ts` (jours calendaires locaux, testé) est repris tel quel.
- **Écarté** : copier tout le moteur (séries, récupération, calendrier) ; repartir d'un gabarit Vite nu.
- **Raison** : Victor veut un dépôt propre. Le moteur d'habitudes change de nature (habitants, vie dure),
  les anciennes règles « aucune pénalité » ne valent plus. Les dates, elles, restent utiles partout.

## B-D2 · Pas encore de Three.js ni de Supabase
- **Décision** : la base ne contient ni la scène 3D ni la connexion Supabase.
- **Écarté** : les installer dès maintenant.
- **Raison** : l'île s'intègre après validation du prototype ; Supabase n'est configuré qu'ensuite.

## B-D3 · Skills installés avec le CLI officiel, versionnés dans le dépôt
- **Décision** : `npx skills add` (CLI de vercel-labs/skills) pour agent-browser et find-skills, dans
  `.claude/skills/`, avec `skills-lock.json` qui fige les versions.
- **Écarté** : copie manuelle des fichiers ; installation globale par session.
- **Raison** : chaque session les retrouve, et `npx skills update` sait les mettre à jour.

## B-D4 · CLI agent-browser installé par un hook de démarrage
- **Décision** : `.claude/hooks/install-agent-browser.sh` (SessionStart) installe le CLI (version figée)
  et, dans le conteneur cloud, pointe vers le Chromium déjà présent.
- **Écarté** : `agent-browser install` (télécharge un second navigateur, bloqué par le réseau du conteneur).
- **Raison** : le skill n'est qu'une porte d'entrée vers le CLI ; sans lui, il ne sert à rien.
