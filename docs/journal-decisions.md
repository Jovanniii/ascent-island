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

## S-D1 · L'appli est la seule à écrire l'île ; l'agent dépose des actions
- **Décision** : l'île (AppData) est envoyée telle quelle dans une table `islands` (un document jsonb par
  compte). L'agent IA lit cet instantané et dépose ses écritures dans `agent_actions` (cocher une habitude,
  ajouter ou finir une tâche, franchir une étape, écrire une histoire). L'appli les applique avec les
  fonctions du moteur à la synchro suivante, puis les marque appliquées ou refusées.
- **Écarté** : des tables relationnelles par entité que l'agent modifierait directement (comme
  prochain-depart) ; l'agent qui modifie le document jsonb.
- **Raison** : la vie de l'île (forme, morts, chronique) est calculée par le moteur côté appli. Si l'agent
  écrivait directement, il faudrait dupliquer ces règles côté serveur ou risquer une île incohérente. Le
  prix : une action de l'agent n'apparaît qu'à la prochaine ouverture de l'appli.

## S-D2 · Accès de l'agent par une adresse secrète (serveur MCP)
- **Décision** : une fonction Supabase `agent` sert un serveur MCP. Son adresse se termine par une clé de
  48 caractères créée depuis l'appli ; seule son empreinte SHA-256 est gardée en base. Une nouvelle clé
  remplace l'ancienne ; « Couper l'accès » la supprime.
- **Écarté** : OAuth (plus lourd à mettre en place, pour un seul utilisateur) ; une clé gardée en clair
  (prochain-depart).
- **Raison** : ChatGPT (mode développeur) accepte un serveur MCP « sans authentification » ; c'est déjà
  le principe qui marche pour prochain-depart.

## S-D3 · Compte par e-mail et mot de passe
- **Décision** : connexion Supabase Auth par e-mail et mot de passe, saisis dans l'appli.
- **Écarté** : lien magique par e-mail.
- **Raison** : sur iPhone, une appli installée sur l'écran d'accueil ne reçoit pas le lien magique (il
  s'ouvre dans Safari, qui a sa propre session).

## S-D4 · Fusion par entité entre deux appareils
- **Décision** : à chaque envoi, un compteur `revision` sert de verrou. Si un autre appareil a envoyé
  entre-temps et que l'île locale a aussi changé, les deux sont fusionnées : chaque habitude, objectif ou
  tâche garde sa version la plus récente (`updatedAt`), la chronique et les journées sont réunies, le reste
  suit l'appareil qui a vécu le plus de jours.
- **Écarté** : « le dernier qui écrit gagne » sur tout le document.
- **Raison** : Victor utilise surtout son téléphone ; la fusion évite de perdre une coche faite ailleurs.

## S-D5 · Client Supabase chargé à la demande
- **Décision** : `@supabase/supabase-js` n'est importé qu'à la première synchro (import dynamique).
- **Écarté** : appels REST écrits à la main.
- **Raison** : bibliothèque officielle (connexion, renouvellement de session), sans alourdir l'ouverture
  de l'appli.

## S-D6 · Droits des tables accordés explicitement
- **Décision** : une migration accorde les droits (GRANT) sur `islands`, `agent_actions` et `agent_keys` à
  l'appli connectée (`authenticated`, au plus juste) et à la fonction de l'agent (`service_role`).
- **Écarté** : compter sur les droits par défaut de Supabase.
- **Raison** : ce projet n'en donne aucun sur les nouvelles tables ; le premier essai de Dot a échoué
  avec « permission denied for table islands ». RLS reste ce qui isole chaque compte.

## S-D7 · Plusieurs agents, leurs droits, et l'annulation
- **Décision** : la brique `acces` commune aux applis de Victor gère les agents (cinq au plus, droits tout,
  lire ou pause). Les clés passent dans le schéma `prive` ; Dot garde son adresse. Chaque action retient son
  auteur et sa cible. L'appli montre l'historique et annule une action avec le moteur (`undoAction.ts`).
- **Écarté** : l'annulation en base de la brique (elle ne connaît pas les règles de l'île) ; annuler un jour
  vécu ou un sommet atteint (l'île a continué sa vie depuis).
- **Raison** : même gestion des agents partout, sans casser S-D1 : l'appli reste seule à écrire l'île.
  Validé par Victor le 1er janvier 2027.

## S-D8 · Les pannes se signalent toutes seules
- **Décision** : en production, une erreur de l'appli ou du serveur de l'agent part vers la fonction Supabase
  `veille` (brique `erreurs` commune aux applis de Victor). Elle envoie le message, la pile technique, la version
  et le titre de la feuille ouverte ; jamais l'île, l'e-mail ni une clé. Un écran cassé propose de rouvrir l'appli.
- **Écarté** : un service externe (Sentry et autres : un compte de plus, des données qui sortent).
- **Raison** : gratuit et automatique ; Victor n'a plus à raconter ce qui plante.

## S-D9 · Un compte par personne, et la visite de l'île de l'autre
- **Décision** : le compte se crée avec un e-mail et un mot de passe, sans e-mail envoyé (brique `comptes` commune) ;
  une clé de secours le rouvre si le mot de passe est oublié. Deux personnes se relient par un code. Chacun garde son
  île ; chacun décide, avec un réglage fermé au départ, si l'autre peut la visiter. Le visiteur regarde seulement.
  Le serveur ne lui envoie qu'une liste blanche (`guestView`) : habitants, rythme, forme, objectifs et flamme. Le nom
  des tâches, celui des étapes, la chronique et la réserve de jours ne sortent jamais.
- **Écarté** : une île commune (chacun a ses habitudes) ; une règle RLS ouvrant la table `islands` à l'autre (elle
  donnerait tout le document) ; l'inscription par e-mail de Supabase (un lien à valider, limité en offre gratuite).
- **Raison** : parcours validé par Victor le 1er janvier 2027 : « chacun son île, que l'autre peut visiter si tu veux ».

## S-D10 · Effacer son compte, avec sept jours pour changer d'avis
- **Décision** : il faut écrire EFFACER. Rien ne bouge pendant sept jours, un rappel s'affiche à l'ouverture et un
  bouton annule tout. Ensuite la base ferme la liaison, puis efface le compte, l'île en ligne, les agents et leur
  journal (`pg_cron`, chaque nuit). L'île du téléphone reste : elle n'appartient qu'à lui. Un agent n'a pas accès à tout ça.
- **Écarté** : un effacement immédiat (une erreur ou un téléphone emprunté détruirait tout) ; une tâche GitHub qui
  appelle le serveur (une porte de plus à garder).
- **Raison** : la dernière pièce des comptes ; gratuit, automatique, et l'autre personne ne perd rien.

## S-D11 · Un compte unique pour toutes les applis de Victor
- **Décision** : l'adresse, le mot de passe, la clé de secours et la liaison à deux vivent dans la fonction `compte`,
  partagée par Tambouille, Envies, Prochain départ et Ascent. Ascent garde son île, sa session et ses agents dans sa
  base ; la table `prive.communs` dit seulement à quel compte appartient chaque personne. Le serveur vérifie la
  personne auprès de `compte`, puis rend un jeton à usage unique qui ouvre la session. Un compte d'avant s'ouvre
  encore avec son ancien mot de passe, et « Passer au compte unique » le rattache sans toucher à l'île. Chaque appli se
  partage à part, et s'efface seule ou avec tout le compte.
- **Écarté** : un compte par appli (première version, remplacée à la demande de Victor) ; déplacer les données
  d'Ascent dans l'autre base (risque inutile) ; un secret partagé entre les deux projets (ce dépôt est public).
- **Raison** : demande de Victor (2 janvier 2027). Rien n'oblige à utiliser toutes les applis.

## B-D11 · Toute l'île en vacances, entre deux dates
- **Décision** : un champ facultatif `vacation` (premier et dernier jour) met toute l'île au repos. Chaque jour de
  vacances vécu est marqué dans `days` : la forme ne baisse pas, la flamme et la braise passent par-dessus, rien ne
  va en banque. Au retour, la forme et le rythme de la semaine ne regardent que les jours vraiment vécus. Une habitude
  faite en vacances compte en bonus. L'agent voit les vacances mais ne les règle pas ; un visiteur voit les habitants
  partis, jamais les dates prévues. Si un autre appareil ignorait les vacances, la fusion suit celui qui les connaît.
- **Écarté** : mettre chaque habitant en pause d'un coup (la flamme casserait, et il faudrait retenir qui l'était
  déjà) ; des vacances sans date de fin (facile à oublier) ; cocher la veille (revient sur B-D6, à valider à part).
- **Raison** : demande de Victor (2 janvier 2027). Dix-huit jours d'absence suffisaient à tuer un habitant en pleine forme.

## C-D1 · Caméra : un doigt pour se déplacer, deux doigts pour tourner
- **Décision** : glisser un doigt déplace la caméra ; avec deux doigts, tourner les doigts ou les glisser
  de côté fait pivoter l'île, les glisser en haut ou en bas l'incline, pincer zoome. À la souris, même
  logique : clic gauche pour se déplacer, clic droit (ou Maj) pour tourner, molette pour zoomer.
- **Écarté** : garder un doigt pour tourner (demande inverse de Victor) ; laisser la souris à l'ancienne
  (deux logiques différentes entre téléphone et ordinateur).
- **Raison** : demande de Victor (31 décembre 2026) ; c'est aussi le geste des applis de cartes.

## U-D1 · Mises à jour annoncées, jamais en plein geste
- **Décision** : le service worker télécharge en silence (`registerType: 'prompt'`), puis un panneau dit ce
  que la version apporte et propose de l'installer. Elle s'installe seule à l'ouverture suivante, ou après
  30 minutes d'absence si aucune feuille n'est ouverte. La phrase est la dernière ligne de
  `.github/mise-a-jour.txt`, à écrire pour Victor dans chaque PR qui change l'appli.
- **Écarté** : garder le rechargement automatique (il coupait une saisie en cours) ; copier la brique du
  dépôt `socle` (écrite pour Expo).
- **Raison** : mêmes règles que dans les autres applis de Victor.
