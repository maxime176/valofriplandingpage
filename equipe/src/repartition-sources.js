// Répartition de la tonne et de la crème selon trois sources : hypothèse de l'Excel, scan, vente.
// Règles métier uniquement, sans DOM (page « Hypothèses vs réel »).

/** @typedef {ReturnType<typeof import('./core.js').createGisement>} Gisement */
/** @typedef {import('./core.js').Piece} Piece */

/** @param {number[]} v */
const somme = (v) => v.reduce((a, b) => a + b, 0);
/** @param {Piece[]} ps @param {string} cat */
const deCategorie = (ps, cat) => ps.filter((p) => p.categorie === cat);

/** @typedef {'hypothese' | 'scan' | 'vente'} SourceRepartition */
/**
 * Une part de la tonne : pièces et kg ; `estimePieces` / `estimeKg` quand la valeur est estimée (≈).
 * @typedef {{libelle: string, pieces: number, kg: number, estimePieces?: boolean, estimeKg?: boolean}} PartSource
 */

const CREME = /** @type {const} */ (['Premium', 'Milieu de gamme', 'Bas de gamme']);
const AVANT_MACHINE = 'Écrémé avant machine';
const ECREME_MACHINE = 'Écrémé machine';

/**
 * La tonne (écrémé avant machine, crème par catégorie, écrémé machine) et la crème seule, selon trois sources :
 * l'hypothèse de l'Excel (premium corrigé), le scan (pesées et pièces scannées) et la vente (pièces à l'étape « vendu »).
 * Toute la tonne, sans filtre.
 * @param {Gisement} g
 * @returns {{tonne: Record<SourceRepartition, PartSource[]>, creme: Record<SourceRepartition, PartSource[]>}}
 */
export function repartitionSources(g) {
  const h = g.referentiel.hypotheses;
  const pesees = g.referentiel.pesees;
  const e = g.entonnoir();
  const tous = g.filtrer({});
  const pm = g.poidsMoyens();
  const volumeHyp = h.gisementKg * (1 - h.partEcremeAvantMachine);
  const cremeHyp = volumeHyp * h.partCremeDuVolumeATrier;
  /** @param {string} libelle @param {number} kg */
  const hyp = (libelle, kg) => ({ libelle, kg, pieces: Math.round(kg / h.poidsMoyenKg) });
  /** @param {string} libelle @param {Piece[]} ps */
  const vendues = (libelle, ps) => ({ libelle, pieces: ps.length, kg: somme(ps.map((p) => p.kg)), estimeKg: true });
  const vente = tous.filter((p) => p.saisie.etape === 'vendu');

  /** @type {Record<SourceRepartition, PartSource[]>} */
  const tonne = {
    hypothese: [
      hyp(AVANT_MACHINE, h.gisementKg * h.partEcremeAvantMachine),
      { libelle: 'Premium', kg: h.premiumCorrige.kg, pieces: h.premiumCorrige.pieces },
      ...CREME.slice(1).map((cat) => hyp(cat, cremeHyp * h.repartitionCreme[cat])),
      hyp(ECREME_MACHINE, volumeHyp * h.partEcremeMachineDuVolumeATrier),
    ],
    scan: [
      { libelle: AVANT_MACHINE, kg: e.ecremeAvantMachine.kg, pieces: pm.kgScanne ? Math.round(e.ecremeAvantMachine.kg / (pm.kgScanne / pm.piecesScannees)) : 0, estimePieces: true },
      ...CREME.map((cat) => ({ libelle: cat, kg: pesees.creme[cat] ?? 0, pieces: deCategorie(tous, cat).length })),
      { libelle: ECREME_MACHINE, kg: e.ecremeMachine, pieces: deCategorie(tous, 'Écrémé').length },
    ],
    vente: [
      { libelle: AVANT_MACHINE, pieces: 0, kg: 0 },
      ...CREME.map((cat) => vendues(cat, deCategorie(vente, cat))),
      vendues(ECREME_MACHINE, deCategorie(vente, 'Écrémé')),
    ],
  };
  const creme = /** @type {Record<SourceRepartition, PartSource[]>} */ (Object.fromEntries(Object.entries(tonne)
    .map(([source, parts]) => [source, parts.filter((p) => CREME.some((c) => c === p.libelle))])));
  return { tonne, creme };
}
