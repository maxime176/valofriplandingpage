# valofrip_landing

Site vitrine de Valofrip, publié par GitHub Pages sur www.valofrip.fr.

- Les pages sont `index.html`, `mentions-legales.html` et `merci.html`. L'en-tête et le pied de page sont recopiés dans les trois : une modification doit être faite dans chacune.
- Après toute modification des classes Tailwind dans les pages : `npm install`, puis `npm run build`, et versionner `assets/site.css`.
- Avant de publier : `npm test` (test de fumée Playwright, puis tests unitaires de l'espace d'équipe : `npm run test:unit`).

## Espace d'équipe (`equipe/`)

Outil interne des co-fondateurs, réservé au compte `contact@valofrip.fr`. Les données sont dans la base Supabase *Base_espace_equipe* (organisation Valofrip) ; le site les lit après connexion, sans serveur à lui.

- `equipe/src/supabase.js` : connexion et lecture des tables. La clé qui y figure est la clé publique : sans connexion, la base ne renvoie rien (Row Level Security).
- Tables : `pieces` (une ligne par vêtement : colonnes de scan figées + colonnes de saisie), `bales` (cartons), `referentiel` (hypothèses et pesées).
- Droits : le compte connecté lit tout et ne peut modifier que les colonnes de saisie de `pieces`. Les listes de valeurs (condition manuelle, étape, plateformes, vendu sur) sont imposées par la base, même en SQL, ainsi que « vendu sur » réservé à l'étape « vendu ».
- `supabase/migrations/` : le schéma, dans l'ordre d'application. Toute modification de la base passe par une nouvelle migration versionnée ici.
