// Règles de saisie de la fiche « Suivi et publication » : lecture du formulaire, contrôles, changements à envoyer.
// Aucun accès au DOM ni à la base : testé tel quel dans Node.

/**
 * Valeurs du formulaire, telles que le navigateur les donne (textes ; cases cochées pour les plateformes et Kiabi).
 * @typedef {{condition_manuelle: string, etape: string, plateformes: string[], vendu_sur: string,
 *   chemin_photos: string, titre: string, description: string, categorie_vinted: string, prix_publication: string,
 *   kiabi: boolean}} Formulaire
 * Saisie d'une pièce, telle que la base la stocke : null = non renseigné ; `kiabi` vaut toujours oui ou non.
 * @typedef {{condition_manuelle: string | null, etape: string | null, plateformes: string[] | null,
 *   vendu_sur: string | null, chemin_photos: string | null, titre: string | null, description: string | null,
 *   categorie_vinted: string | null, prix_publication: number | null, kiabi: boolean}} Saisie
 */

/** Valeur proposée par les filtres pour un champ vide. */
export const NON_RENSEIGNE = 'non renseigné';

/** Plateformes en texte, « Vinted, Beebs » ; null si aucune. @param {string[] | null} plateformes */
export const textePlateformes = (plateformes) => (plateformes?.length ? plateformes.join(', ') : null);

/** Valeurs permises, identiques aux contraintes de la base (supabase/migrations). */
export const CONDITIONS = ['ok', 'à laver', 'à réparer', 'trou', 'tache', 'bouilli', 'usé / bouloché', 'invendable'];
export const ETAPES = ['non publié', 'packshot généré', 'brouillon', 'publié', 'vendu'];
export const PLATEFORMES = ['Vinted', 'Vestiaire Collectif', 'Beebs', 'Le Bon Coin'];

/** Les champs de saisie, dans l'ordre de la fiche (= colonnes de la table `pieces`). @type {(keyof Saisie)[]} */
export const CHAMPS_SAISIE = ['condition_manuelle', 'etape', 'plateformes', 'vendu_sur', 'chemin_photos',
  'titre', 'description', 'categorie_vinted', 'prix_publication', 'kiabi'];

/**
 * Lit le formulaire. `erreurs` associe un champ à son message ; vide si tout est valide.
 * @param {Formulaire} f
 * @returns {{saisie: Saisie, erreurs: Partial<Record<keyof Saisie, string>>}}
 */
export function lireSaisie(f) {
  /** @type {Partial<Record<keyof Saisie, string>>} */
  const erreurs = {};
  const prixTexte = texte(f.prix_publication);
  const prix = prixTexte === null ? null : Number(prixTexte.replace(',', '.'));
  if (prix !== null && !(Number.isFinite(prix) && prix >= 0)) {
    erreurs.prix_publication = 'Prix invalide : un nombre en euros, par exemple 12,50.';
  }
  // Arrondi au centime, comme la colonne numeric(10, 2) de la base : la mémoire et la base restent identiques.
  const prixCentimes = prix !== null && Number.isFinite(prix) ? Math.round(prix * 100) / 100 : prix;
  if (texte(f.vendu_sur) !== null && texte(f.etape) !== 'vendu') {
    erreurs.vendu_sur = '« Vendu sur » demande l’étape « vendu ».';
  }
  return {
    saisie: {
      condition_manuelle: texte(f.condition_manuelle),
      etape: texte(f.etape),
      plateformes: f.plateformes.length ? [...f.plateformes] : null,
      vendu_sur: texte(f.vendu_sur),
      chemin_photos: texte(f.chemin_photos),
      titre: texte(f.titre),
      description: texte(f.description),
      categorie_vinted: texte(f.categorie_vinted),
      prix_publication: prixCentimes,
      kiabi: f.kiabi,
    },
    erreurs,
  };
}

/** Texte rogné, ou null s'il ne reste rien. @param {string} s */
function texte(s) {
  const t = s.trim();
  return t === '' ? null : t;
}

/**
 * Champs dont la valeur diffère entre deux saisies : c'est ce qu'il faut envoyer à la base.
 * Les plateformes sont comparées sans tenir compte de l'ordre.
 * @param {Saisie} avant @param {Saisie} apres
 * @returns {Partial<Saisie>}
 */
export function changements(avant, apres) {
  /** @type {Partial<Saisie>} */
  const diff = {};
  for (const champ of /** @type {(keyof Saisie)[]} */ (Object.keys(apres))) {
    if (formeComparable(avant[champ]) !== formeComparable(apres[champ])) /** @type {any} */ (diff)[champ] = apres[champ];
  }
  return diff;
}

/** Forme comparable d'une valeur de saisie. @param {unknown} v */
function formeComparable(v) {
  return JSON.stringify(Array.isArray(v) ? [...v].sort() : v ?? null);
}
