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

## B-D5 · Modèle de données v1 : un seul document AppData, prêt pour la synchronisation
- **Décision** : toute l'île tient dans un document `AppData` (`schemaVersion: 1`, `src/engine/model.ts`), stocké en
  localStorage derrière l'interface `Store` (`load`, `save`, `subscribe`). Chaque habitude, objectif, tâche et
  événement a un identifiant UUID et une date de mise à jour. Les habitudes ne sont jamais supprimées mais archivées,
  pour que la chronique garde ses noms. Un événement de chronique peut porter son propre `text`.
- **Écarté** : IndexedDB dès maintenant ; un schéma en plusieurs tables locales.
- **Raison** : quelques dizaines de ko, lus d'un bloc à l'ouverture. Le fil Supabase enverra le document entier
  (jsonb) et l'agent IA de Victor déposera des actions appliquées par les fonctions pures du moteur. Le champ `text`
  lui permettra d'écrire lui-même les histoires.

## B-D6 · Le passage des jours est calculé à l'ouverture, de façon reproductible
- **Décision** : `catchUp(data, ctx)` vit chaque jour écoulé depuis la dernière visite (forme, niveaux, morts,
  événements, flamme, banque). Le hasard d'un jour dépend de sa date. Seul le jour en cours peut être coché.
  Au-delà d'un an d'absence, seule la dernière année est rejouée.
- **Écarté** : cocher les jours passés (« fait après coup ») ; un serveur qui fait vivre l'île la nuit.
- **Raison** : c'est la règle du prototype validé (la vie est dure, la braise rattrape hier une fois par semaine).
  Reproductible, la même île donne la même histoire sur deux appareils.

## B-D7 · Six métiers, un habitant par métier
- **Décision** : fermier, boulangère, skieur (repris du prototype), plus pêcheur, apicultrice et jardinière, avec
  leurs domaines, leurs histoires et leurs liens. Un métier ne peut servir qu'à une habitude à la fois : six
  habitudes au plus.
- **Écarté** : un habitant générique répétable ; des domaines placés au hasard.
- **Raison** : chaque domaine a sa place pensée sur l'île (vallée, place, piste, baie, colline, rivière) et grandit
  avec le niveau. Six suffisent pour démarrer ; d'autres métiers pourront s'ajouter.

## B-D8 · Trois cordées à la fois, cinq grimpeurs
- **Décision** : jusqu'à trois objectifs en cours, un par sommet. Le grimpeur est attribué automatiquement (Nina,
  Paco, Hugo, Inès, Zoé), en privilégiant ceux qui n'ont jamais grimpé. Quatre étapes nommables ; à la quatrième,
  le grimpeur part au refuge et repasse de temps en temps au village.
- **Écarté** : un nombre d'objectifs illimité ; laisser choisir le grimpeur.
- **Raison** : l'île a trois sommets lisibles. Le choix automatique garde la création rapide.

## B-D9 · Scène 3D reprise du prototype en JavaScript, typée par des fichiers .d.ts
- **Décision** : `src/scene/island.js` (décor, domaines, cordées, moutons) et `src/scene/runtime.js` (rendu,
  caméra libre, sons, toucher) restent en JavaScript, très proches du prototype validé, avec une interface typée
  (`runtime.d.ts`). Les entités se créent et disparaissent à la volée selon les données.
- **Écarté** : tout réécrire en TypeScript strict dès cette étape.
- **Raison** : garder exactement le rendu que Victor a validé et livrer vite. La logique métier, elle, est en
  TypeScript et testée.

## B-D10 · Polices embarquées, mode démo séparé
- **Décision** : Fredoka et Nunito via `@fontsource` (servies par l'appli, disponibles hors ligne). L'adresse `?demo`
  ouvre une île de démonstration rangée sous une autre clé, avec des boutons pour faire passer le temps.
- **Écarté** : Google Fonts (réseau, vie privée) ; des données de démonstration dans la vraie île.
- **Raison** : l'appli doit marcher hors ligne, et Victor doit pouvoir montrer l'île sans toucher à la sienne.
