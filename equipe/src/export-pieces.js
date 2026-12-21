// Export CSV de toutes les pièces (sauvegarde) : colonnes du scan puis de saisie, noms de colonnes de la base.
// Aucun accès au DOM : le contenu est testé dans Node ; le téléchargement passe par telechargerCsv (format Excel :
// point-virgule, virgule décimale). Pour réimporter dans Supabase, convertir d'abord (décimales, tableau des plateformes).
import { CHAMPS_SAISIE, textePlateformes } from './saisie.js';

/** @typedef {ReturnType<typeof import('./core.js').createGisement>} Gisement */

/**
 * Toutes les pièces, quels que soient les filtres, avec leur saisie à jour.
 * Les plateformes sont écrites « Vinted, Beebs », Kiabi « true » ou « false » (comme dans la base).
 * @param {Gisement} g
 * @returns {{entetes: string[], lignes: (string | number | null)[][]}}
 */
export function tableExport(g) {
  const scan = g.colonnesScan();
  return {
    entetes: [...scan, ...CHAMPS_SAISIE, 'modifie_le'],
    lignes: g.filtrer({}).map((p) => [
      ...scan.map((c) => p.scan[c] ?? null),
      ...CHAMPS_SAISIE.map((c) => (c === 'plateformes' ? textePlateformes(p.saisie.plateformes)
        : c === 'kiabi' ? String(p.saisie.kiabi) : p.saisie[c])),
      p.modifieLe,
    ]),
  };
}
