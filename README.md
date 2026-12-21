# valofrip_landing

Site vitrine de Valofrip, publié par GitHub Pages sur www.valofrip.fr.

- Les pages sont `index.html`, `mentions-legales.html` et `merci.html`. L'en-tête et le pied de page sont recopiés dans les trois : une modification doit être faite dans chacune.
- Après toute modification des classes Tailwind dans les pages : `npm install`, puis `npm run build`, et versionner `assets/site.css`.
- Avant de publier : `npm test` (test de fumée Playwright, puis tests unitaires de l'espace d'équipe : `npm run test:unit`).

## Espace d'équipe (`equipe/`)

Outil interne des co-fondateurs (valofrip.fr/equipe), réservé au compte `contact@valofrip.fr`. Les données sont dans la base Supabase *Base_espace_equipe* (organisation Valofrip, offre gratuite) ; le site les lit après connexion, sans serveur à lui.

### La base

- Tables :
  - `pieces` : une ligne par vêtement, clé `ref`. Colonnes de scan, figées, et colonnes de saisie : `condition_manuelle`, `etape`, `plateformes`, `vendu_sur`, `chemin_photos`, `titre`, `description`, `categorie_vinted`, `prix_publication`, `kiabi` (oui / non, non par défaut ; aussi modifiable par une case dans Analyses > Pièces), et `modifie_le` (rempli automatiquement à chaque modification).
  - `bales` : les cartons.
  - `referentiel` : hypothèses et pesées, en JSON.
- Listes de valeurs imposées par la base, même en SQL :
  - condition manuelle : ok, à laver, à réparer, trou, tache, bouilli, usé / bouloché, invendable ;
  - étape : non publié, packshot généré, brouillon, publié, vendu ;
  - plateformes et vendu sur : Vinted, Vestiaire Collectif, Beebs, Le Bon Coin ;
  - « vendu sur » n'est accepté que pour l'étape « vendu ».
- `supabase/migrations/` : le schéma, dans l'ordre d'application. Toute modification de la base (une valeur de liste en plus, une colonne) passe par une nouvelle migration versionnée ici. Pour une liste de valeurs, mettre à jour aussi `equipe/src/saisie.js` : un test vérifie que les deux concordent.
- Modifications en masse : en SQL dans Supabase (`update pieces set … where …`), pas depuis le site.

### Les droits

- Un seul utilisateur, `contact@valofrip.fr`, créé dans Supabase (Authentication > Users) ; les inscriptions sont désactivées.
- Row Level Security sur les trois tables : sans connexion, la base ne renvoie rien.
- Connecté : lecture des trois tables ; modification limitée aux colonnes de saisie de `pieces` (droits par colonne). Aucune création ni suppression de ligne depuis le site.
- La clé écrite dans `equipe/src/supabase.js` est la clé publique : elle ne donne accès à rien sans connexion, à part la fonction `ping()`.
- `ping()` ne lit aucune donnée et renvoie 1 : elle sert seulement à l'anti-pause.

### Anti-pause

L'offre gratuite de Supabase met en pause un projet inactif pendant 7 jours. Le workflow `.github/workflows/anti-pause.yml` appelle `ping()` le lundi et le jeudi (`scripts/anti-pause.mjs`) ; s'il échoue, il apparaît en rouge dans l'onglet Actions. On peut le lancer à la main : Actions > Anti-pause Supabase > Run workflow.

Le dépôt est public : GitHub désactive un workflow planifié après 60 jours sans commit, après avoir prévenu par e-mail. Il suffit alors de le réactiver dans l'onglet Actions.

### Sauvegarde

Analyses > « Exporter toutes les pièces (CSV) » télécharge toutes les pièces avec leur saisie. Faire un export avant une grosse série de saisies ou une modification en SQL.

### Code et tests

- `equipe/src/` : modules JavaScript sans bibliothèque ni étape de construction, typés par commentaires JSDoc.
  - Le calcul (`core.js`, `analyses.js`, `repartition-sources.js`, `saisie.js`, `camembert.js`) n'accède ni au DOM ni à la base : il est testé dans Node.
  - Les pages s'appellent `page-*.js`.
- `npm test` lance les tests Playwright puis les tests unitaires (`tests/unit/`).
  - Dans les tests Playwright de l'espace d'équipe, Supabase est simulé par `tests/aides-equipe.js` : aucun test ne touche la vraie base.
  - À lancer avant chaque publication.
