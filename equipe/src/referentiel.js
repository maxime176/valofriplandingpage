// Référentiel de tri : catégories, correspondances Trosort et souffleries.
// Les pesées et les hypothèses chiffrées sont des données (data/referentiel.json), livrées chiffrées avec les pièces.

/** Catégories de tri corrigées, dans l'ordre d'affichage. */
export const CATEGORIES = /** @type {const} */ (['Premium', 'Milieu de gamme', 'Bas de gamme', 'Écrémé', 'Non classé']);

/** Catégorie des pièces dont la catégorie corrigée ne correspond à aucune catégorie Valofrip. */
export const NON_CLASSE = 'Non classé';

/** @typedef {typeof CATEGORIES[number]} Categorie */

/** Catégorie corrigée (sorting reason Trosort) → catégorie Valofrip ; toute autre valeur → Non classé. */
export const CATEGORIE_PAR_SORTING_REASON = /** @type {Record<string, Categorie>} */ ({
  'Premium': 'Premium',
  'Crème Magasin': 'Milieu de gamme',
  'Crème Magasin / Vintage': 'Milieu de gamme',
  'Crème Kilo': 'Bas de gamme',
  'Ecrémé': 'Écrémé',
});

/**
 * Soufflerie d'une pièce, d'après sa catégorie corrigée (valeurs Trosort, sans accent : « Ecrémé »).
 * Une pièce recatégorisée à la main a été déplacée vers la bale de cette soufflerie avant le scellage.
 * Valeur absente → soufflerie d'origine (sorting_nbr).
 */
export const SOUFFLERIE_PAR_SORTING_REASON = /** @type {Record<string, number>} */ ({
  'Ecrémé': 0,
  'Premium': 1,
  'Crème Magasin / Vintage': 2,
  'Crème Magasin': 2,
  'Mid': 2,
  'Crème Kilo': 3,
  'Budget': 3,
});

/**
 * Les souffleries (sorties de la machine) : numéro Trosort, libellé, couleur du bandeau de bale.
 * @typedef {{num: number, nom: string, couleur: string}} Soufflerie
 * @type {Soufflerie[]}
 */
export const SOUFFLERIES = [
  { num: 0, nom: 'Écrémé', couleur: '#8A9BB0' },
  { num: 1, nom: 'Premium', couleur: '#1B365D' },
  { num: 2, nom: 'Crème Magasin / Vintage', couleur: '#3B7A87' },
  { num: 3, nom: 'Crème Kilo', couleur: '#7FA36E' },
];

/** Une pièce scannée moins de ce délai avant le scellage de sa bale est « à vérifier » (elle peut être dans la suivante). */
export const MARGE_A_VERIFIER_MIN = 2;

/**
 * Trosort note l'heure de scellage à la minute : une pièce scannée pendant cette minute est dans la bale.
 * La bale est donc réputée scellée à la dernière seconde de sa minute (+ 59 s).
 */
export const FIN_DE_MINUTE_SCELLAGE_MS = 59_000;
