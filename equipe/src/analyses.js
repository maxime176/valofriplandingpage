// Cœur de calcul (suite) : hypothèses vs réel, valeur de la tonne, analyses, fiabilité des prix.
// Règles métier uniquement, sans DOM. Entrée : le gisement (core.js), les filtres et les paramètres choisis.
import { CATEGORIES, NON_CLASSE } from './referentiel.js';
import { DEFAUTS } from './core.js';

/** @typedef {ReturnType<typeof import('./core.js').createGisement>} Gisement */
/** @typedef {import('./core.js').Piece} Piece */
/** @typedef {import('./core.js').Filtres} Filtres */
/** @typedef {import('./core.js').Unite} Unite */
/** @typedef {'pesée' | 'scan' | 'estimation'} Source */

/** @param {number[]} v */
const somme = (v) => v.reduce((a, b) => a + b, 0);
/** @param {number[]} v */
const moyenne = (v) => (v.length ? somme(v) / v.length : null);
/** @param {Record<string, number>} o */
const sommeObj = (o) => somme(Object.values(o));
/** Valeur d'une pièce dans l'unité choisie. @param {Piece} p @param {Unite} u */
export const valeurPiece = (p, u) => (u === 'kg' ? p.kg : u === 'eur' ? p.prixV0 ?? 0 : 1);
/** @param {Piece[]} ps @param {string} cat */
const deCategorie = (ps, cat) => ps.filter((p) => p.categorie === cat);

// --- Hypothèses vs réel --------------------------------------------------------------------------

/**
 * Une ligne hypothèse / réel. `unite` : '%' (fraction), 'kg', 'g', '€' ou 'pièces'.
 * `ecart` : réel − hypothèse (en points pour un %), `ecartRelatif` : réel ÷ hypothèse − 1.
 * @typedef {{groupe: string, libelle: string, unite: string, hypothese: number, reel: number,
 *   ecart: number, ecartRelatif: number | null, source: Source, note?: string}} LigneHypothese
 */

/** @param {Omit<LigneHypothese, 'ecart' | 'ecartRelatif'>} l @returns {LigneHypothese} */
const ligne = (l) => ({ ...l, ecart: l.reel - l.hypothese, ecartRelatif: l.hypothese ? l.reel / l.hypothese - 1 : null });

/**
 * Chaque hypothèse de l'Excel face au réel de toute la tonne (pesées, comptages de scan, estimations).
 * @param {Gisement} g
 */
export function hypothesesVsReel(g) {
  const h = g.referentiel.hypotheses;
  const pesees = g.referentiel.pesees;
  const e = g.entonnoir();
  const tous = g.filtrer({});
  const volumeHyp = h.gisementKg * (1 - h.partEcremeAvantMachine);
  const cremeHyp = volumeHyp * h.partCremeDuVolumeATrier;
  const cremeScannee = sommeObj(pesees.creme);
  const premium = deCategorie(tous, 'Premium');
  const prixPremium = premium.flatMap((p) => (p.prixV0 == null ? [] : [p.prixV0]));
  const vent = ventilationEcreme(g);
  const pm = g.poidsMoyens();

  /** @type {LigneHypothese[]} */
  const lignes = [
    ligne({ groupe: 'Gisement', libelle: 'Poids du gisement', unite: 'kg', hypothese: h.gisementKg, reel: e.total, source: 'pesée' }),
    ligne({ groupe: 'Gisement', libelle: 'Écrémé avant machine', unite: '%', hypothese: h.partEcremeAvantMachine, reel: e.ecremeAvantMachine.kg / e.total, source: 'pesée' }),
    ligne({ groupe: 'Gisement', libelle: 'Volume à trier en machine', unite: 'kg', hypothese: volumeHyp, reel: e.entreeMachine, source: 'pesée' }),
    ligne({ groupe: 'Machine', libelle: 'Crème (part du volume à trier)', unite: '%', hypothese: h.partCremeDuVolumeATrier, reel: e.creme / e.entreeMachine, source: 'pesée',
      note: 'chaussures et sacs mis de côté inclus' }),
    ligne({ groupe: 'Machine', libelle: 'Écrémé machine (part du volume à trier)', unite: '%', hypothese: h.partEcremeMachineDuVolumeATrier, reel: e.ecremeMachine / e.entreeMachine, source: 'pesée' }),
    ...['Premium', 'Milieu de gamme', 'Bas de gamme'].map((cat) => ligne({
      groupe: 'Répartition de la crème', libelle: `${cat} (part de la crème)`, unite: '%', hypothese: h.repartitionCreme[cat],
      reel: pesees.creme[cat] / cremeScannee, source: 'pesée', note: 'crème scannée, hors chaussures et sacs' })),
    ligne({ groupe: 'Répartition de la crème', libelle: 'Premium (poids)', unite: 'kg', hypothese: h.premiumCorrige.kg, reel: pesees.creme.Premium, source: 'pesée',
      note: 'hypothèse corrigée' }),
    ligne({ groupe: 'Répartition de la crème', libelle: 'Premium (pièces)', unite: 'pièces', hypothese: h.premiumCorrige.pieces, reel: premium.length, source: 'scan',
      note: 'hypothèse corrigée' }),
    ...['Milieu de gamme', 'Bas de gamme'].map((cat) => ligne({
      groupe: 'Répartition de la crème', libelle: `${cat} (poids)`, unite: 'kg', hypothese: cremeHyp * h.repartitionCreme[cat], reel: pesees.creme[cat], source: 'pesée' })),
    ...vent.lignes.map((v) => ligne({ groupe: 'Ventilation de l’écrémé machine', libelle: v.debouche, unite: '%', hypothese: v.hypothese, reel: v.part,
      source: v.debouche === DENIM ? 'pesée' : 'estimation', note: v.debouche === DENIM ? 'pesée' : 'estimé à partir du scan' })),
    ligne({ groupe: 'Pièces', libelle: 'Poids moyen d’une pièce', unite: 'g', hypothese: h.poidsMoyenKg * 1000, reel: (pm.kgScanne / pm.piecesScannees) * 1000, source: 'estimation',
      note: 'pesée ÷ pièces scannées' }),
    ligne({ groupe: 'Prix', libelle: `Premium au-dessus du seuil de ${h.seuilPremium} €`, unite: '%', hypothese: 1, reel: part(premium, (p) => (p.prixV0 ?? 0) >= h.seuilPremium), source: 'scan',
      note: 'l’hypothèse suppose toutes les pièces premium au-dessus du seuil' }),
    ligne({ groupe: 'Prix', libelle: `Milieu de gamme au-dessus du seuil de ${h.seuilMilieu} €`, unite: '%', hypothese: 1,
      reel: part(deCategorie(tous, 'Milieu de gamme'), (p) => (p.prixV0 ?? 0) >= h.seuilMilieu), source: 'scan' }),
    ligne({ groupe: 'Prix', libelle: 'Prix moyen en ligne du premium', unite: '€', hypothese: h.prixMoyenEnLigne, reel: moyenne(prixPremium) ?? 0, source: 'scan',
      note: 'moyenne des prix v0 du premium' }),
  ];

  const seuils = CATEGORIES.map((categorie) => {
    const ps = deCategorie(tous, categorie);
    return { categorie, pieces: ps.length,
      partPremium: part(ps, (p) => (p.prixV0 ?? 0) >= h.seuilPremium), partMilieu: part(ps, (p) => (p.prixV0 ?? 0) >= h.seuilMilieu) };
  });
  return { lignes, seuils, seuilPremium: h.seuilPremium, seuilMilieu: h.seuilMilieu };
}

/** Part des pièces qui vérifient le test (0 si aucune pièce). @param {Piece[]} ps @param {(p: Piece) => boolean} t */
const part = (ps, t) => (ps.length ? ps.filter(t).length / ps.length : 0);

// --- Valeur de la tonne -------------------------------------------------------------------------

/**
 * Paramètres du simulateur. `pctPrix` : prix réellement obtenu en fraction du prix v0 (1 = 100 %).
 * @typedef {{tauxVente: number, pctPrix: number, prixKiloMilieu: number, prixKiloBas: number, objectif: number | null}} ParamsValeur
 */

/** Valeurs par défaut du simulateur, issues de l'Excel. @param {Gisement} g @returns {ParamsValeur} */
export function parametresParDefaut(g) {
  const h = g.referentiel.hypotheses;
  return { tauxVente: h.tauxVente, pctPrix: 1, prixKiloMilieu: h.prixKiloMilieu, prixKiloBas: h.prixKiloBas, objectif: null };
}

/**
 * Chiffre d'affaires de la tonne selon les hypothèses et selon les prix scannés (sélection filtrée), et taux de
 * vente du premium nécessaire pour atteindre l'objectif (borné à 0–100 %, `atteignable` faux au-delà).
 * @param {Gisement} g @param {Filtres} f @param {ParamsValeur} prm
 */
export function simulerValeur(g, f, prm) {
  const h = g.referentiel.hypotheses;
  const ps = g.filtrer(f);
  const volumeHyp = h.gisementKg * (1 - h.partEcremeAvantMachine);
  const cremeHyp = volumeHyp * h.partCremeDuVolumeATrier;
  const hyp = {
    premium: h.premiumCorrige.pieces * prm.tauxVente * h.prixMoyenEnLigne,
    milieu: cremeHyp * h.repartitionCreme['Milieu de gamme'] * prm.prixKiloMilieu,
    bas: cremeHyp * h.repartitionCreme['Bas de gamme'] * prm.prixKiloBas,
  };
  const v0Premium = somme(deCategorie(ps, 'Premium').map((p) => p.prixV0 ?? 0));
  const kgMilieu = somme(deCategorie(ps, 'Milieu de gamme').map((p) => p.kg));
  const kgBas = somme(deCategorie(ps, 'Bas de gamme').map((p) => p.kg));
  const scan = {
    premium: v0Premium * prm.tauxVente * prm.pctPrix,
    milieu: kgMilieu * prm.prixKiloMilieu,
    bas: kgBas * prm.prixKiloBas,
  };
  /** @param {{premium: number, milieu: number, bas: number}} c */
  const avecTotal = (c) => ({ ...c, total: c.premium + c.milieu + c.bas });

  let tauxNecessaire = null;
  if (prm.objectif != null) {
    const reste = prm.objectif - scan.milieu - scan.bas;
    const base = v0Premium * prm.pctPrix;
    const brut = reste <= 0 ? 0 : base > 0 ? reste / base : Infinity;
    tauxNecessaire = { taux: Math.min(Math.max(brut, 0), 1), atteignable: brut <= 1 };
  }
  return { hypothese: avecTotal(hyp), scanne: avecTotal(scan), v0Premium, kgMilieu, kgBas, tauxNecessaire };
}

// --- Ventilation de l'écrémé machine ------------------------------------------------------------

const DENIM = 'Denim (isolation)';
const DEBOUCHES = [DENIM, 'Chiffon coton (essuyage)', 'Coton couleur', 'Polyester', 'CSR', 'Autre', 'Enfouissement'];
const COULEURS_CLAIRES = new Set(['Blanc', 'Beige', 'Gris', 'Crème']);
const SYNTHETIQUES = new Set(['Polyester', 'Nylon', 'Acrylique', 'Élasthanne']);

/**
 * Débouché d'une pièce d'écrémé : première règle qui s'applique, dans l'ordre validé.
 * L'enfouissement n'est pas détectable au scan : aucune pièce n'y va.
 * @param {Piece} p
 */
export function debouche(p) {
  const [principale] = p.matieres;
  if (p.article === 'Jeans' || p.matieres.includes('Denim')) return DENIM;
  if (p.matieres.length === 1 && principale === 'Coton' && p.couleurs.length > 0 && p.couleurs.every((c) => COULEURS_CLAIRES.has(c))) {
    return 'Chiffon coton (essuyage)';
  }
  if (principale === 'Coton') return 'Coton couleur';
  if (SYNTHETIQUES.has(principale)) return 'Polyester';
  if (principale === undefined || principale === 'Viscose') return 'CSR';
  return 'Autre';
}

/**
 * Ventilation estimée de l'écrémé machine (toute la tonne) : le denim prend sa pesée réelle, les autres débouchés
 * se partagent le reste au prorata de leurs pièces. Comparée à l'hypothèse. Toujours « estimé à partir du scan ».
 * @param {Gisement} g
 */
export function ventilationEcreme(g) {
  const { pesees, hypotheses } = g.referentiel;
  const ecreme = deCategorie(g.filtrer({}), 'Écrémé');
  /** @type {Record<string, number>} */
  const n = Object.fromEntries(DEBOUCHES.map((d) => [d, 0]));
  for (const p of ecreme) n[debouche(p)] += 1;
  const totalKg = sommeObj(pesees.ecremeMachine);
  const denimKg = pesees.ecremeMachine.Denim;
  const autresPieces = ecreme.length - n[DENIM];
  const lignes = DEBOUCHES.map((d) => {
    const kg = d === DENIM ? denimKg : autresPieces ? ((totalKg - denimKg) * n[d]) / autresPieces : 0;
    return { debouche: d, pieces: n[d], kg, part: kg / totalKg, hypothese: hypotheses.ventilationEcreme[d] ?? 0 };
  });
  const poidsEcreme = g.poidsMoyens().lignes.find((l) => l.categorie === 'Écrémé')?.poidsMoyen ?? 0;
  return { lignes, totalKg, denimPeseKg: denimKg, denimDetectePieces: n[DENIM], denimDetecteKg: n[DENIM] * poidsEcreme };
}

// --- Analyses par catégorie ----------------------------------------------------------------------

/**
 * Tableau croisé valeur × catégorie dans l'unité choisie, lignes triées par total décroissant.
 * Une pièce peut porter plusieurs valeurs (matières citées) : elle compte alors pour chacune.
 * @param {Piece[]} ps @param {(p: Piece) => string | string[]} valeurs @param {Unite} unite
 */
export function croiser(ps, valeurs, unite) {
  const categories = CATEGORIES.filter((c) => ps.some((p) => p.categorie === c));
  /** @type {Map<string, Record<string, number>>} */
  const m = new Map();
  /** @type {Record<string, number>} */
  const totalCategorie = Object.fromEntries(categories.map((c) => [c, 0]));
  for (const p of ps) {
    const val = valeurPiece(p, unite);
    totalCategorie[p.categorie] += val;
    const vs = valeurs(p);
    for (const v of Array.isArray(vs) ? vs : [vs]) {
      const ligneV = m.get(v) ?? Object.fromEntries(categories.map((c) => [c, 0]));
      ligneV[p.categorie] += val;
      m.set(v, ligneV);
    }
  }
  const lignes = [...m].map(([valeur, parCategorie]) => ({ valeur, parCategorie, total: sommeObj(parCategorie) }))
    .sort((a, b) => b.total - a.total || a.valeur.localeCompare(b.valeur, 'fr'));
  return { categories, lignes, totalCategorie };
}

/** Matière principale d'une pièce (la première citée). @param {Piece} p */
export const matierePrincipale = (p) => p.matieres[0] ?? 'Inconnue';

const TRANCHES_PRIX = [[0, 5], [5, 10], [10, 15], [15, 20], [20, 30], [30, Infinity]];
/** @param {number} a @param {number} b */
const libelleTranchePrix = (a, b) => (b === Infinity ? `${a} € et plus` : `${a} – ${b} €`);
/** Tranche de prix v0 d'une pièce (null sans prix). @param {Piece} p */
export function tranchePrix(p) {
  if (p.prixV0 == null) return null;
  const t = TRANCHES_PRIX.find(([a, b]) => /** @type {number} */ (p.prixV0) >= a && /** @type {number} */ (p.prixV0) < b) ?? TRANCHES_PRIX[0];
  return libelleTranchePrix(t[0], t[1]);
}

/**
 * Défauts de la sélection : par type (occurrences et pièces touchées, par catégorie), part des pièces touchées et
 * nombre moyen de défauts par pièce par catégorie, part des pièces touchées selon la tranche de prix et l'état.
 * @param {Piece[]} ps
 */
export function analyseDefauts(ps) {
  const categories = CATEGORIES.filter((c) => ps.some((p) => p.categorie === c));
  const parType = Object.keys(DEFAUTS).map((type) => {
    /** @type {Record<string, number>} */
    const touchees = Object.fromEntries(categories.map((c) => [c, 0]));
    let occurrences = 0;
    for (const p of ps) {
      const k = p.defauts[type] ?? 0;
      occurrences += k;
      if (k) touchees[p.categorie] += 1;
    }
    return { type, libelle: DEFAUTS[type], occurrences, pieces: sommeObj(touchees), touchees };
  }).filter((t) => t.occurrences > 0).sort((a, b) => b.pieces - a.pieces);
  const parCategorie = categories.map((categorie) => {
    const c = deCategorie(ps, categorie);
    return { categorie, pieces: c.length, partTouchee: part(c, (p) => p.nbDefauts > 0), defautsParPiece: moyenne(c.map((p) => p.nbDefauts)) ?? 0 };
  });
  /** @param {(p: Piece) => string | null} cle */
  const selon = (cle) => {
    /** @type {Map<string, Piece[]>} */
    const m = new Map();
    for (const p of ps) { const k = cle(p); if (k != null) m.set(k, [...(m.get(k) ?? []), p]); }
    return [...m].map(([valeur, groupe]) => ({ valeur, pieces: groupe.length, partTouchee: part(groupe, (p) => p.nbDefauts > 0),
      defautsParPiece: moyenne(groupe.map((p) => p.nbDefauts)) ?? 0 }));
  };
  const ordrePrix = TRANCHES_PRIX.map(([a, b]) => libelleTranchePrix(a, b));
  return {
    categories, parType, parCategorie,
    parPrix: selon(tranchePrix).sort((a, b) => ordrePrix.indexOf(a.valeur) - ordrePrix.indexOf(b.valeur)),
    parEtat: selon((p) => p.etat).sort((a, b) => b.pieces - a.pieces),
  };
}

/**
 * Marques de la sélection : volume, prix v0 moyen, brand tier. `classement` : marques d'au moins `minPieces`
 * pièces, de la plus chère à la moins chère en moyenne.
 * @param {Piece[]} ps @param {number} minPieces
 */
export function analyseMarques(ps, minPieces) {
  /** @type {Map<string, Piece[]>} */
  const m = new Map();
  for (const p of ps) if (p.marque !== 'Inconnu') m.set(p.marque, [...(m.get(p.marque) ?? []), p]);
  const marques = [...m].map(([marque, groupe]) => {
    const prix = groupe.flatMap((p) => (p.prixV0 == null ? [] : [p.prixV0]));
    /** @type {Record<string, number>} */
    const parCategorie = {};
    for (const p of groupe) parCategorie[p.categorie] = (parCategorie[p.categorie] ?? 0) + 1;
    return { marque, pieces: groupe.length, prixMoyen: moyenne(prix), brandTier: groupe[0].brandTier, parCategorie };
  });
  return {
    volume: [...marques].sort((a, b) => b.pieces - a.pieces || a.marque.localeCompare(b.marque, 'fr')),
    classement: marques.filter((x) => x.pieces >= minPieces).sort((a, b) => (b.prixMoyen ?? 0) - (a.prixMoyen ?? 0)),
    inconnues: ps.filter((p) => p.marque === 'Inconnu').length,
  };
}

/** Histogramme des prix v0 par pas de 1 € (avec cumul), de 0 au prix maximal. @param {Piece[]} ps */
export function histogrammePrix(ps) {
  const prix = ps.flatMap((p) => (p.prixV0 == null ? [] : [Math.floor(p.prixV0)]));
  const max = prix.length ? Math.max(...prix) : -1;
  const n = Array.from({ length: max + 1 }, () => 0);
  for (const x of prix) n[x] += 1;
  let cumul = 0;
  return { barres: n.map((k, prixBas) => ({ prixBas, pieces: k, cumul: (cumul += k) })), sansPrix: ps.length - prix.length };
}

/** Précision de la machine : catégorie machine (sorting label) × catégorie corrigée (sorting reason). @param {Piece[]} ps */
export function precisionMachine(ps) {
  const machines = [...new Set(ps.map((p) => p.sortingLabel))].sort();
  const corrigees = [...new Set(ps.map((p) => p.sortingReason))].sort();
  /** @type {Record<string, Record<string, number>>} */
  const cellules = Object.fromEntries(machines.map((m) => [m, Object.fromEntries(corrigees.map((c) => [c, 0]))]));
  for (const p of ps) cellules[p.sortingLabel][p.sortingReason] += 1;
  return { machines, corrigees, cellules, total: ps.length, reclassees: ps.filter((p) => p.sortingLabel !== p.sortingReason).length };
}

// --- Fiabilité des prix --------------------------------------------------------------------------

/** Tranche de confiance de 0,1 (0 = « < 0,1 », 9 = « 0,9 – 1 »), null sans confiance. @param {number | null} c */
export const trancheConfiance = (c) => (c == null ? null : Math.min(9, Math.floor(c * 10 + 1e-9)));
const LIBELLES_CONFIANCE = Array.from({ length: 10 }, (_, i) => (i === 0 ? '< 0,1' : `${(i / 10).toFixed(1).replace('.', ',')} – ${((i + 1) / 10).toFixed(1).replace('.', ',')}`));

/** Gros écart v0 / v2 : v2 ≥ 2 × v0 ou v2 ≤ ½ × v0, et au moins 10 € d'écart. @param {Piece} p */
export const grosEcart = (p) => p.prixV0 != null && p.prixV2 != null
  && (p.prixV2 >= 2 * p.prixV0 || p.prixV2 <= p.prixV0 / 2) && Math.abs(p.prixV2 - p.prixV0) >= 10;

const TRANCHES_RAPPORT = [[0, 0.5, '< 0,5'], [0.5, 0.8, '0,5 – 0,8'], [0.8, 1.25, '0,8 – 1,25'], [1.25, 2, '1,25 – 2'], [2, Infinity, '≥ 2']];

/**
 * Fiabilité du prix v0 et comparaison avec v2 sur la sélection.
 * @param {Piece[]} ps
 */
export function fiabilitePrix(ps) {
  const avecConf = ps.filter((p) => p.confiance != null);
  const n = Array.from({ length: 10 }, () => 0);
  for (const p of avecConf) n[/** @type {number} */ (trancheConfiance(p.confiance))] += 1;
  const tranches = n.map((k, i) => ({ libelle: LIBELLES_CONFIANCE[i], pieces: k, part: avecConf.length ? k / avecConf.length : 0 }));

  /** Confiance moyenne par groupe. @param {(p: Piece) => string | null} cle @param {number} [min] */
  const confianceSelon = (cle, min = 1) => {
    /** @type {Map<string, number[]>} */
    const m = new Map();
    for (const p of avecConf) { const k = cle(p); if (k != null) m.set(k, [...(m.get(k) ?? []), /** @type {number} */ (p.confiance)]); }
    return [...m].filter(([, v]) => v.length >= min).map(([valeur, v]) => ({ valeur, pieces: v.length, confianceMoyenne: moyenne(v) ?? 0 }))
      .sort((a, b) => b.pieces - a.pieces);
  };
  const ordrePrix = TRANCHES_PRIX.map(([a, b]) => libelleTranchePrix(a, b));

  const paires = ps.filter((p) => p.prixV0 != null && p.prixV2 != null && p.prixV0 > 0);
  const rapports = paires.map((p) => /** @type {number} */ (p.prixV2) / /** @type {number} */ (p.prixV0));
  const repartitionRapport = TRANCHES_RAPPORT.map(([a, b, libelle]) => ({ libelle: String(libelle),
    pieces: rapports.filter((r) => r >= Number(a) && r < Number(b)).length }));
  const gros = paires.filter(grosEcart).sort((a, b) => Math.abs(/** @type {number} */ (b.prixV2) - /** @type {number} */ (b.prixV0))
    - Math.abs(/** @type {number} */ (a.prixV2) - /** @type {number} */ (a.prixV0)));
  const ecartParConfiance = LIBELLES_CONFIANCE.map((libelle, i) => {
    const grp = paires.filter((p) => trancheConfiance(p.confiance) === i);
    return { tranche: i, libelle, pieces: grp.length, ecartMoyen: moyenne(grp.map((p) => Math.abs(/** @type {number} */ (p.prixV2) - /** @type {number} */ (p.prixV0)))),
      partGrosEcarts: part(grp, grosEcart) };
  }).filter((x) => x.pieces > 0);
  const triRapports = [...rapports].sort((a, b) => a - b);
  return {
    tranches, sansConfiance: ps.length - avecConf.length, sansPrix: ps.filter((p) => p.prixV0 == null || p.prixV2 == null).length,
    confianceMoyenne: moyenne(avecConf.map((p) => /** @type {number} */ (p.confiance))),
    parPrix: confianceSelon(tranchePrix).sort((a, b) => ordrePrix.indexOf(a.valeur) - ordrePrix.indexOf(b.valeur)),
    parGenre: confianceSelon((p) => p.genre),
    parMarque: confianceSelon((p) => (p.marque === 'Inconnu' ? null : p.marque), 10),
    parType: confianceSelon((p) => p.type, 10),
    parCategorie: confianceSelon((p) => p.categorie).sort((a, b) => CATEGORIES.indexOf(/** @type {any} */ (a.valeur)) - CATEGORIES.indexOf(/** @type {any} */ (b.valeur))),
    nuage: paires.map((p) => ({ ref: p.ref, v0: /** @type {number} */ (p.prixV0), v2: /** @type {number} */ (p.prixV2) })),
    repartitionRapport, grosEcarts: gros, ecartParConfiance,
    comparaison: {
      paires: paires.length,
      moyenneV0: moyenne(paires.map((p) => /** @type {number} */ (p.prixV0))),
      moyenneV2: moyenne(paires.map((p) => /** @type {number} */ (p.prixV2))),
      rapportMedian: triRapports.length ? triRapports[Math.floor((triRapports.length - 1) / 2)] * 0.5 + triRapports[Math.ceil((triRapports.length - 1) / 2)] * 0.5 : null,
      partV2Superieur: part(paires, (p) => /** @type {number} */ (p.prixV2) > /** @type {number} */ (p.prixV0)),
      correlation: correlation(paires.map((p) => /** @type {number} */ (p.prixV0)), paires.map((p) => /** @type {number} */ (p.prixV2))),
    },
  };
}

/** Corrélation de Pearson (null si indéfinie). @param {number[]} x @param {number[]} y */
function correlation(x, y) {
  const mx = moyenne(x), my = moyenne(y);
  if (mx == null || my == null) return null;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

export { DENIM, NON_CLASSE };
