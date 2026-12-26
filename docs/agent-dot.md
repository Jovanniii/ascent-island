# Connecter Ascent à Dot (ChatGPT)

## Ce que Dot peut faire
- **Lire l'île** : habitants et leur forme, ce qui reste à faire cette semaine, objectifs, tâches,
  sept derniers jours, chronique récente.
- **Écrire** : cocher ou décocher une habitude (aujourd'hui ou un jour que l'île n'a pas encore vécu),
  ajouter une tâche (urgente ou non), finir une tâche, franchir l'étape d'un objectif, écrire l'histoire
  d'un événement de la chronique.
- Ses écritures sont **en attente** jusqu'à la prochaine ouverture de l'appli, qui les applique.

## Mise en place (une fois)
1. Dans l'appli : Réglages > Compte et Dot > Créer mon compte (e-mail + mot de passe). Valider le lien
   reçu par e-mail, puis se connecter dans l'appli. L'île part en ligne.
2. Toujours là : **Connecter Dot**. Copier l'adresse affichée (elle ne s'affiche qu'une fois).
3. Dans ChatGPT, sur le web : Réglages > Applis > Paramètres avancés > activer le **mode développeur**.
4. **Créer une appli** : nom « Ascent », adresse du serveur MCP = l'adresse copiée, authentification
   **Aucune**. Elle apparaît dans « Brouillons ».
5. Dans une discussion avec Dot, ajouter l'appli Ascent (outil « Mode développeur ») et demander :
   « Lis mon île ».

## Rappels
Dans ChatGPT, une tâche programmée (par exemple chaque matin à 8 h) peut demander à Dot :
« Lis mon île et rappelle-moi mes tâches urgentes et les habitudes qui restent à faire aujourd'hui. »
Le soir : « Écris les histoires des événements de la chronique qui n'en ont pas. »

## Sécurité
- L'adresse contient la clé : qui l'a peut lire et modifier l'île. Ne pas la partager.
- « Nouvelle adresse » remplace l'ancienne ; « Couper l'accès » supprime la clé.
- Seule l'empreinte de la clé est gardée en base. Les tables sont protégées par RLS : chaque compte ne
  voit que son île.

## Côté technique
- Base : `supabase/migrations/` (tables `islands`, `agent_actions`, `agent_keys`).
- Serveur MCP : `supabase/functions/agent/` (déployé sans vérification JWT : la clé fait foi).
- Protocole partagé appli/serveur, testé : `supabase/functions/_shared/island.ts`.
- Synchro côté appli : `src/sync/`.
