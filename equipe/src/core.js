// Cœur de calcul de l'Espace d'équipe : toutes les règles métier vivent ici.
// Entrée : les données brutes déchiffrées. Sortie : les grandeurs affichées par les pages.
// Aucun accès au DOM : ce module est testé tel quel dans Node.
import {
  CATEGORIES, CATEGORIE_PAR_SORTING_REASON, NON_CLASSE, SOUFFLERIE_PAR_SORTING_REASON, MARGE_A_VERIFIER_MIN,
  FIN_DE_MINUTE_SCELLAGE_MS, SOUFFLERIES,
} from './referentiel.js';
import { CHAMPS_SAISIE, CONDITIONS, ETAPES, NON_RENSEIGNE, PLATEFORMES } from './saisie.js';

/**
 * Données telles que produites par build.py : une table par fichier source.
 * @typedef {{columns: string[], rows: (string | number | boolean | null)[][]}} Table
 * @typedef {{pieces: Table, bales: Table, referentiel: Referentiel}} RawData
 * Pesées réelles de la tonne (kg, tare des chariots déduite) et hypothèses du business model (data/referentiel.json).
 * - `ecremeAvantMachine` : retiré à la main avant la machine ; `creme` : sorties premium, milieu et bas de gamme ;
 * - `misDeCote` : chaussures et sacs retirés à la main de la crème, non scannés ; `ecremeMachine` : sortie écrémé.
 * @typedef {{
 *   pesees: {ecremeAvantMachine: Record<string, number>, creme: Record<string, number>, misDeCote: number,
 *     ecremeMachine: Record<string, number>},
 *   hypotheses: Hypotheses
 * }} Referentiel
 * Hypothèses du business model (Excel « Objectif test », premium corrigé). Parts en fraction (0,3 = 30 %).
 * @typedef {{
 *   gisementKg: number, partEcremeAvantMachine: number, partCremeDuVolumeATrier: number,
 *   repartitionCreme: Record<string, number>, premiumCorrige: {kg: number, pieces: number},
 *   partEcremeMachineDuVolumeATrier: number, ventilationEcreme: Record<string, number>, poidsMoyenKg: number,
 *   seuilPremium: number, seuilMilieu: number, prixMoyenEnLigne: number, tauxVente: number,
 *   prixKiloMilieu: number, prixKiloBas: number
 * }} Hypotheses
 * @typedef {import('./referentiel.js').Categorie} Categorie
 */

/**
 * Une pièce scannée, avec ses valeurs prêtes à filtrer et afficher.
 * @typedef {{
 *   ref: string, categorie: Categorie, prixV0: number | null, prixV2: number | null, confiance: number | null,
 *   genre: string, rayon: string, type: string, taille: string, marque: string, brandTier: string,
 *   matieres: string[], etat: string, defauts: Record<string, number>, nbDefauts: number,
 *   couleurs: string[], scanne: string, dateScan: string, validePar: string, photo: string | null, kg: number,
 *   catalogue: string[], article: string, matieresBrutes: string, couleursBrutes: string, brandTierBrut: number | null,
 *   sortingLabel: string, sortingReason: string, sortingNbr: number | null,
 *   soufflerie: number, recategorise: boolean, bale: Bale | null, aVerifier: boolean,
 *   baleSuivante: number | null, baleOrigine: number | null, carton: string,
 *   saisie: import('./saisie.js').Saisie, modifieLe: string | null, scan: Record<string, string | number | null>
 * }} Piece
 */

/**
 * Une bale (carton ou sac) scellée sur une soufflerie, d'après l'historique Trosort.
 * `scellee` : « aaaa-mm-jj hh:mm » (Trosort donne la minute) ; `items` : contenu déclaré par Trosort.
 * @typedef {{serial: number, soufflerie: number, nom: string, scellee: string, items: number, par: string}} Bale
 */

/**
 * État des filtres globaux. Absent ou vide = pas de filtre. Une borne de plage peut être null (ouverte).
 * @typedef {{
 *   categorie?: string[], prix?: Plage, genre?: string[], type?: string[], taille?: string[],
 *   marque?: string[], brandTier?: string[], matiere?: string[], etat?: string[], defauts?: string[],
 *   nbDefauts?: Plage, couleur?: string[], carton?: string[], dateScan?: [string | null, string | null], validePar?: string[],
 *   confiance?: Plage, etape?: string[], conditionManuelle?: string[], plateformes?: string[], venduSur?: string[],
 *   kiabi?: string[]
 * }} Filtres
 * @typedef {[number | null, number | null]} Plage
 * @typedef {keyof Filtres} CleFiltre
 */

/** Totaux d'une sélection. `kgPese` : le poids est une pesée réelle (sinon une estimation). */
/** @typedef {{pieces: number, valeurV0: number, kg: number, kgPese: boolean}} Totaux */

/**
 * Indicateurs clés d'une sélection : ses totaux, ses prix v0 moyen et médian (pièces avec un prix v0) et la part
 * de pièces de marque connue. `null` quand la sélection n'a aucune pièce (ou aucun prix).
 * @typedef {Totaux & {prixMoyen: number | null, prixMedian: number | null, partMarquesConnues: number | null}} Indicateurs
 */

/** Une pastille de filtre actif ; `valeur` est absente pour une plage (la pastille couvre toute la plage). */
/** @typedef {{cle: CleFiltre, valeur?: string, libelle: string}} Pastille */

// --- Unités ------------------------------------------------------------------------------------

export const UNITES = /** @type {const} */ ([
  { id: 'kg', libelle: 'kg' },
  { id: 'pieces', libelle: 'Pièces' },
  { id: 'eur', libelle: '€' },
]);
/** @typedef {typeof UNITES[number]['id']} Unite */

/** Valeur d'un total dans l'unité choisie. @param {Totaux} t @param {Unite} unite */
export const enUnite = (t, unite) => (unite === 'kg' ? t.kg : unite === 'eur' ? t.valeurV0 : t.pieces);

// --- Libellés français des valeurs Trosort -------------------------------------------------

const GENRES = { Women: 'Femme', Men: 'Homme', Unisex: 'Unisexe', Girls: 'Fille', Boys: 'Garçon' };
const RAYONS = { Women: 'Femme', Men: 'Homme', Kids: 'Enfant' };
const ETATS = {
  'New with label': 'Neuf avec étiquette', 'New without label': 'Neuf sans étiquette',
  'Very good condition': 'Très bon état', 'Good condition': 'Bon état', 'Satisfactory': 'Satisfaisant',
};
const MATIERES = {
  Cotton: 'Coton', Polyester: 'Polyester', Elastane: 'Élasthanne', Viscose: 'Viscose', Acrylic: 'Acrylique',
  Denim: 'Denim', Nylon: 'Nylon', Wool: 'Laine', Lace: 'Dentelle', Fleece: 'Polaire', Silk: 'Soie', Linen: 'Lin',
  'Faux fur': 'Fausse fourrure', Velour: 'Velours ras', Sequin: 'Sequins', Mesh: 'Maille filet',
  'Faux leather': 'Simili cuir', Cashmere: 'Cachemire', Satin: 'Satin', Leather: 'Cuir', Tulle: 'Tulle',
  Velvet: 'Velours', Mohair: 'Mohair', Merino: 'Mérinos', Flannel: 'Flanelle', Suede: 'Daim', Alpaca: 'Alpaga',
};
const COULEURS = {
  White: 'Blanc', Grey: 'Gris', Black: 'Noir', Blue: 'Bleu', Navy: 'Bleu marine', Pink: 'Rose', Purple: 'Violet',
  'Light blue': 'Bleu clair', Red: 'Rouge', Green: 'Vert', Brown: 'Marron', Burgundy: 'Bordeaux', Beige: 'Beige',
  Yellow: 'Jaune', Khaki: 'Kaki', Orange: 'Orange', Multi: 'Multicolore', Cream: 'Crème', Turquoise: 'Turquoise',
  Lilac: 'Lilas', Rose: 'Vieux rose', 'Dark green': 'Vert foncé', Mustard: 'Moutarde', Mint: 'Menthe',
  Silver: 'Argent', Gold: 'Or', Apricot: 'Abricot', Coral: 'Corail',
};
/** Types de défauts Trosort → libellé. */
export const DEFAUTS = /** @type {Record<string, string>} */ ({
  debris: 'Débris', soft_stain: 'Tache légère', stain: 'Tache', loose_thread: 'Fil tiré', fraying: 'Effilochage',
  pilling: 'Bouloches', hole: 'Trou', heavy_wear: 'Usure forte', glitch: 'Anomalie', altered: 'Retouché',
});
const INCONNU = 'Inconnu';

/** @param {Record<string, string>} table @param {unknown} v */
const traduire = (table, v) => (v == null || v === '' || v === 'Unknown' ? INCONNU : table[String(v)] ?? String(v));

/** @param {unknown} v */
const liste = (v) => (v == null ? [] : String(v).split(',').map((s) => s.trim()).filter(Boolean));

/** @param {unknown} v */
function libelleTaille(v) {
  const s = v == null ? '' : String(v);
  if (!s || s === 'Unknown') return 'Inconnue';
  const [prefixe, reste] = s.split('_');
  if (reste === undefined) return s;
  switch (prefixe) {
    case 'fr': return `FR ${reste}`;
    case 'kids': return `Enfant ${reste}`;
    case 'baby': return `Bébé ${reste.replace('m', ' mois')}`;
    case 'waist': return `W${reste}`;
    default: return s;
  }
}

/** @param {string} nom brut, ex. « Cotton (NIR) » */
const libelleMatiere = (nom) => traduire(MATIERES, nom.replace(/\s*\(NIR\)$/, ''));
/** @param {string} nom brut, ex. « navy » */
const libelleCouleur = (nom) => traduire(COULEURS, nom.charAt(0).toUpperCase() + nom.slice(1));

/** @param {unknown} top @param {unknown} bottom */
function compterDefauts(top, bottom) {
  /** @type {Record<string, number>} */
  const n = {};
  for (const d of [...liste(top), ...liste(bottom)]) {
    const cle = d.toLowerCase().replace(/ /g, '_');
    n[cle] = (n[cle] ?? 0) + 1;
  }
  return n;
}

/** @param {unknown} v */
const nombre = (v) => (typeof v === 'number' ? v : null);

/** Somme des valeurs d'une liste ou d'un objet. @param {Record<string, number> | number[]} o */
const somme = (o) => Object.values(o).reduce((a, b) => a + b, 0);
/** @param {number} v */
const auCentime = (v) => Math.round(v * 100) / 100;

/** Médiane d'une liste de nombres (null si vide). @param {number[]} v */
function mediane(v) {
  if (!v.length) return null;
  const t = [...v].sort((a, b) => a - b);
  const m = t.length >> 1;
  return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2;
}

// --- Sortes de filtres : comment chacune teste une pièce et se décrit -----------------------

const fmtNombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
/** @param {string} iso aaaa-mm-jj */
const fmtDate = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/**
 * @typedef {{
 *   teste: (valeurs: any, filtre: any[]) => boolean,
 *   parValeur: boolean,
 *   decrit?: (filtre: any[], unite?: string) => string,
 * }} Sorte
 */

/** Une plage [min, max] où chaque borne peut manquer. @param {any} v @param {any[]} plage */
const dansPlage = (v, [min, max]) => v != null && (min == null || v >= min) && (max == null || v <= max);

/** @param {(x: any) => string} fmt @param {[string, string, string]} mots */
const decrirePlage = (fmt, [entre, des, jusqua]) => (/** @type {any[]} */ [min, max], unite = '') => {
  const u = unite ? ` ${unite}` : '';
  if (min != null && max != null) return `${fmt(min)} ${entre} ${fmt(max)}${u}`;
  return min != null ? `${des} ${fmt(min)}${u}` : `${jusqua} ${fmt(max)}${u}`;
};

/** @type {Record<'multi' | 'auMoinsUne' | 'toutes' | 'plage' | 'dates', Sorte>} */
const SORTES = {
  multi: { parValeur: true, teste: (v, f) => f.includes(v) },
  auMoinsUne: { parValeur: true, teste: (v, f) => f.some((x) => v.includes(x)) },
  toutes: { parValeur: true, teste: (v, f) => f.every((x) => v.includes(x)) },
  plage: { parValeur: false, teste: dansPlage, decrit: decrirePlage((x) => fmtNombre.format(x), ['à', 'dès', 'jusqu’à']) },
  dates: { parValeur: false, teste: dansPlage, decrit: decrirePlage(fmtDate, ['au', 'à partir du', 'jusqu’au']) },
};

// --- Dimensions de filtre, dans l'ordre d'importance -----------------------------------------

/**
 * @typedef {{cle: CleFiltre, libelle: string, sorte: keyof typeof SORTES, prioritaire: boolean,
 *   valeurs: (p: Piece) => any, unite?: string, pas?: number, libelleValeur?: (v: string) => string,
 *   liste?: string[]}} Dimension
 * `liste` : valeurs toujours proposées, dans cet ordre, même sans pièce (champs saisis dans la fiche).
 */

/**
 * Filtre sur un champ saisi dans la fiche : un champ vide vaut « non renseigné », et toute la liste est proposée.
 * Les plateformes (plusieurs par pièce) se filtrent « au moins une ».
 * @param {CleFiltre} cle @param {string} libelle @param {keyof import('./saisie.js').Saisie} champ
 * @param {string[]} valeurs @param {boolean} prioritaire @returns {Dimension}
 */
function filtreSuivi(cle, libelle, champ, valeurs, prioritaire) {
  const plusieurs = champ === 'plateformes';
  return {
    cle, libelle, prioritaire, sorte: plusieurs ? 'auMoinsUne' : 'multi', liste: [NON_RENSEIGNE, ...valeurs],
    valeurs: (p) => {
      const v = p.saisie[champ];
      if (plusieurs) return Array.isArray(v) && v.length ? v : [NON_RENSEIGNE];
      return v ?? NON_RENSEIGNE;
    },
  };
}

/** @type {Dimension[]} */
export const DIMENSIONS = [
  { cle: 'categorie', libelle: 'Catégorie', sorte: 'multi', prioritaire: true, valeurs: (p) => p.categorie },
  { cle: 'prix', libelle: 'Prix', sorte: 'plage', prioritaire: true, valeurs: (p) => p.prixV0, unite: '€', pas: 1 },
  { cle: 'genre', libelle: 'Genre', sorte: 'multi', prioritaire: true, valeurs: (p) => p.genre },
  { cle: 'type', libelle: 'Type', sorte: 'multi', prioritaire: true, valeurs: (p) => p.type },
  { cle: 'taille', libelle: 'Taille', sorte: 'multi', prioritaire: true, valeurs: (p) => p.taille },
  filtreSuivi('etape', 'Étape', 'etape', ETAPES, true),
  filtreSuivi('conditionManuelle', 'Condition manuelle', 'condition_manuelle', CONDITIONS, true),
  { cle: 'kiabi', libelle: 'Kiabi', sorte: 'multi', prioritaire: true, liste: ['oui', 'non'], valeurs: (p) => (p.saisie.kiabi ? 'oui' : 'non') },
  { cle: 'marque', libelle: 'Marque', sorte: 'multi', prioritaire: false, valeurs: (p) => p.marque },
  { cle: 'brandTier', libelle: 'Brand tier', sorte: 'multi', prioritaire: false, valeurs: (p) => p.brandTier },
  { cle: 'matiere', libelle: 'Matière', sorte: 'auMoinsUne', prioritaire: false, valeurs: (p) => p.matieres },
  { cle: 'etat', libelle: 'État', sorte: 'multi', prioritaire: false, valeurs: (p) => p.etat },
  { cle: 'defauts', libelle: 'Défauts présents', sorte: 'toutes', prioritaire: false, valeurs: (p) => Object.keys(p.defauts),
    libelleValeur: (v) => DEFAUTS[v] ?? v },
  { cle: 'nbDefauts', libelle: 'Nombre de défauts', sorte: 'plage', prioritaire: false, valeurs: (p) => p.nbDefauts, pas: 1 },
  { cle: 'couleur', libelle: 'Couleur', sorte: 'auMoinsUne', prioritaire: false, valeurs: (p) => p.couleurs },
  { cle: 'carton', libelle: 'Carton', sorte: 'multi', prioritaire: false, valeurs: (p) => p.carton },
  { cle: 'dateScan', libelle: 'Date de scan', sorte: 'dates', prioritaire: false, valeurs: (p) => p.dateScan },
  { cle: 'validePar', libelle: 'Validé par', sorte: 'multi', prioritaire: false, valeurs: (p) => p.validePar },
  { cle: 'confiance', libelle: 'Confiance prix', sorte: 'plage', prioritaire: false, valeurs: (p) => p.confiance, pas: 0.05 },
  filtreSuivi('plateformes', 'Plateformes', 'plateformes', PLATEFORMES, false),
  filtreSuivi('venduSur', 'Vendu sur', 'vendu_sur', PLATEFORMES, false),
];
const DIMENSION = /** @type {Record<CleFiltre, Dimension>} */ (Object.fromEntries(DIMENSIONS.map((d) => [d.cle, d])));

/** Libellé affiché d'une valeur de filtre. @param {Dimension} d @param {string} v */
const libelleValeur = (d, v) => (d.libelleValeur ? d.libelleValeur(v) : v);

/**
 * Le filtre a-t-il au moins une valeur ou une borne ?
 * @param {unknown} v
 */
export const filtreActif = (v) => Array.isArray(v) && v.some((x) => x != null && x !== '');

// --- Bales : dans quel carton se trouve chaque pièce -------------------------------------------

/** Horodatage Trosort « aaaa-mm-jj hh:mm[:ss.mmm] » → millisecondes (heure locale traitée comme UTC). @param {string} s */
const instant = (s) => Date.parse(`${s.replace(' ', 'T')}Z`);
const MINUTE = 60_000;

/** Nom d'une soufflerie. @param {number} num */
const nomSoufflerie = (num) => SOUFFLERIES.find((s) => s.num === num)?.nom ?? `soufflerie ${num}`;
/** Libellé de carton d'une pièce, tel qu'utilisé par le filtre « Carton ». @param {Bale | null} bale @param {number} soufflerie */
const libelleCarton = (bale, soufflerie) => (bale ? `Bale ${bale.serial}` : `Bale en cours (non scellée) · ${nomSoufflerie(soufflerie)}`);

/** @param {Table} table @returns {Bale[]} */
function lireBales(table) {
  const col = Object.fromEntries(table.columns.map((c, i) => [c, i]));
  return table.rows.map((r) => ({
    serial: Number(r[col.bale_serial]), soufflerie: Number(r[col.blower]), nom: String(r[col.bale] ?? ''),
    scellee: String(r[col.sealed_at] ?? ''), items: Number(r[col.items] ?? 0), par: String(r[col.closed_by] ?? ''),
  }));
}

/**
 * Règles de l'app actuelle, reprises à l'identique :
 * - la soufflerie d'une pièce vient de sa catégorie corrigée (à défaut, de sa soufflerie d'origine) ;
 * - la pièce est dans la première bale de cette soufflerie scellée après son scan ; Trosort donne l'heure de
 *   scellage à la minute, donc une pièce scannée pendant la minute du scellage est comptée dedans ;
 * - sans bale scellée après le scan, elle est dans le carton en cours ;
 * - scannée moins de MARGE_A_VERIFIER_MIN avant le scellage, elle est « à vérifier » (peut-être dans la suivante) ;
 * - une pièce recatégorisée a pour bale d'origine celle de sa soufflerie d'origine (elle en a été retirée).
 * @param {Piece[]} pieces @param {Bale[]} bales
 */
function affecterBales(pieces, bales) {
  /** @type {Map<number, {bale: Bale, limite: number}[]>} */
  const parSoufflerie = new Map();
  for (const b of [...bales].sort((x, y) => instant(x.scellee) - instant(y.scellee))) {
    const liste = parSoufflerie.get(b.soufflerie) ?? [];
    liste.push({ bale: b, limite: instant(b.scellee) + FIN_DE_MINUTE_SCELLAGE_MS });
    parSoufflerie.set(b.soufflerie, liste);
  }
  /** Index de la première bale de la soufflerie dont la limite est ≥ au scan. @param {number} souf @param {number} t */
  const premiere = (souf, t) => {
    const liste = parSoufflerie.get(souf) ?? [];
    const k = liste.findIndex((x) => x.limite >= t);
    return { liste, k };
  };
  for (const p of pieces) {
    const t = instant(p.scanne);
    p.soufflerie = SOUFFLERIE_PAR_SORTING_REASON[p.sortingReason] ?? p.sortingNbr ?? 0;
    p.recategorise = p.soufflerie !== p.sortingNbr;
    const { liste, k } = premiere(p.soufflerie, t);
    if (k >= 0) {
      p.bale = liste[k].bale;
      p.aVerifier = (liste[k].limite - t) / MINUTE < MARGE_A_VERIFIER_MIN;
      p.baleSuivante = liste[k + 1]?.bale.serial ?? null;
    }
    p.carton = libelleCarton(p.bale, p.soufflerie);
    p.baleOrigine = p.bale?.serial ?? null;
    if (p.recategorise && p.sortingNbr != null) {
      const origine = premiere(p.sortingNbr, t);
      p.baleOrigine = origine.k >= 0 ? origine.liste[origine.k].bale.serial : null;
    }
  }
}

/**
 * @param {RawData} data
 */
export function createGisement(data) {
  const { columns, rows } = data.pieces;
  const col = Object.fromEntries(columns.map((c, i) => [c, i]));
  /** Colonnes du scan telles que la base les nomme (sans les colonnes de saisie). */
  const colonnesScan = columns.filter((c) => !(/** @type {string[]} */ (CHAMPS_SAISIE)).includes(c) && c !== 'modifie_le');

  /** @type {Piece[]} */
  const pieces = rows.map((row) => {
    /** @param {string} c */
    const v = (c) => (c in col ? row[col[c]] : null);
    const catalogue = String(v('catalog') ?? '').split('→').map((s) => s.trim()).filter(Boolean);
    const rayon = traduire(RAYONS, catalogue[0] ?? null);
    const defauts = compterDefauts(v('defects_top'), v('defects_bottom'));
    return {
      ref: String(v('ref')),
      categorie: CATEGORIE_PAR_SORTING_REASON[String(v('sorting_reason'))] ?? NON_CLASSE,
      prixV0: nombre(v('price_v0')),
      prixV2: nombre(v('price_v2')),
      confiance: nombre(v('price_confidence')),
      genre: traduire(GENRES, v('gender')),
      rayon,
      // « rayon › catégorie » : le niveau intermédiaire du catalogue (ex. « Clothing ») n'apporte rien.
      type: catalogue.length > 1 ? `${rayon} › ${catalogue[catalogue.length - 1]}` : rayon,
      taille: libelleTaille(v('size')),
      marque: traduire({}, v('brand')),
      brandTier: v('brand_tier') == null ? INCONNU : `Tier ${v('brand_tier')}`,
      matieres: [...new Set(liste(v('material')).map(libelleMatiere))],
      etat: traduire(ETATS, v('state')),
      defauts,
      nbDefauts: Object.values(defauts).reduce((a, b) => a + b, 0),
      couleurs: [...new Set(liste(v('colors')).map(libelleCouleur))],
      scanne: String(v('scanned') ?? ''),
      dateScan: String(v('scanned') ?? '').slice(0, 10),
      validePar: v('validated') == null ? 'Non validé' : String(v('validated')),
      photo: v('photo_url') == null ? null : String(v('photo_url')),
      kg: 0,
      catalogue,
      article: catalogue.at(-1) ?? INCONNU,
      matieresBrutes: v('material') == null ? '' : String(v('material')),
      couleursBrutes: v('colors') == null ? '' : String(v('colors')),
      brandTierBrut: nombre(v('brand_tier')),
      sortingLabel: String(v('sorting_label') ?? ''),
      sortingReason: String(v('sorting_reason') ?? ''),
      sortingNbr: nombre(v('sorting_nbr')),
      soufflerie: 0, recategorise: false, bale: null, aVerifier: false, baleSuivante: null, baleOrigine: null, carton: '',
      // Suivi et publication, saisis dans la fiche (null = non renseigné).
      // Kiabi : oui ou non, jamais vide (une pièce sans valeur n'est pas Kiabi).
      saisie: /** @type {import('./saisie.js').Saisie} */ (/** @type {unknown} */ (Object.fromEntries(CHAMPS_SAISIE.map((c) =>
        [c, c === 'kiabi' ? v(c) === true : v(c) ?? null])))),
      modifieLe: v('modifie_le') == null ? null : String(v('modifie_le')),
      // Valeurs brutes du scan, pour l'export de sauvegarde.
      scan: Object.fromEntries(colonnesScan.map((c) => [c, /** @type {string | number | null} */ (v(c))])),
    };
  });

  // Poids estimé d'une pièce : pesée de sa catégorie ÷ pièces scannées de la catégorie.
  // Les non classées prennent le poids moyen de tout le scanné (décision du fondateur).
  const { pesees, hypotheses } = data.referentiel;
  // Pesées des pièces scannées, par catégorie (763 kg) : les chaussures et sacs mis de côté n'ont pas été scannés.
  const peseesScannees = /** @type {Record<string, number>} */ ({ ...pesees.creme, 'Écrémé': somme(pesees.ecremeMachine) });
  const totalPese = somme(peseesScannees);
  const nbParCategorie = /** @type {Record<string, number>} */ ({});
  for (const p of pieces) nbParCategorie[p.categorie] = (nbParCategorie[p.categorie] ?? 0) + 1;
  const poidsMoyen = /** @type {Record<string, number>} */ ({ [NON_CLASSE]: totalPese / (pieces.length || 1) });
  for (const [cat, kg] of Object.entries(peseesScannees)) poidsMoyen[cat] = kg / (nbParCategorie[cat] || 1);
  for (const p of pieces) p.kg = poidsMoyen[p.categorie];

  const bales = lireBales(data.bales);
  affecterBales(pieces, bales);
  const parRef = new Map(pieces.map((p) => [p.ref.toUpperCase(), p]));
  /** Nombre de saisies reportées depuis le chargement : change quand les comptes par valeur changent. */
  let saisies = 0;
  const balesRecentes = () => [...bales].sort((a, b) => b.serial - a.serial);

  /**
   * Tous les cartons : bales scellées (plus récentes d'abord) puis carton en cours de chaque soufflerie.
   * `valeurFiltre` : valeur du filtre global « Carton » (= libellé de carton des pièces) ;
   * `libelleSelecteur` : texte proposé dans le sélecteur de la page Contenu carton ; `titre` : en-tête de la page.
   * @type {{id: string, valeurFiltre: string, libelleSelecteur: string, titre: string, nomFichier: string,
   *   bale: Bale | null, soufflerie: number}[]}
   */
  const cartons = [
    ...balesRecentes().map((b) => ({
      id: `bale-${b.serial}`, valeurFiltre: libelleCarton(b, b.soufflerie), bale: b, soufflerie: b.soufflerie,
      libelleSelecteur: `Bale ${b.serial} · ${b.nom} · scellée le ${b.scellee.slice(8, 10)}/${b.scellee.slice(5, 7)} ${b.scellee.slice(11, 16)}`,
      titre: `Bale ${b.serial} · ${b.nom}`, nomFichier: `carton_${b.serial}.csv`,
    })),
    ...SOUFFLERIES.map((s) => ({
      id: `en-cours-${s.num}`, valeurFiltre: libelleCarton(null, s.num), bale: null, soufflerie: s.num,
      libelleSelecteur: libelleCarton(null, s.num), titre: libelleCarton(null, s.num),
      nomFichier: `carton_en_cours_${s.nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}.csv`,
    })),
  ];
  /** @type {Map<string, ReturnType<typeof calculerContenu>>} */
  const contenus = new Map();
  const ordreCartons = new Map(cartons.map((c, i) => [c.valeurFiltre, i]));

  /** @param {typeof cartons[number]} c */
  function calculerContenu(c) {
    const serial = c.bale?.serial;
    const dedans = pieces.filter((p) => p.carton === c.valeurFiltre).sort((a, b) => (a.scanne < b.scanne ? -1 : a.scanne > b.scanne ? 1 : 0));
    const retirees = serial == null ? [] : pieces.filter((p) => p.baleOrigine === serial && p.bale?.serial !== serial);
    const valeurV0 = Math.round(dedans.reduce((s, p) => s + (p.prixV0 ?? 0), 0) * 100) / 100;
    return { bale: c.bale, soufflerie: c.soufflerie, titre: c.titre, nomFichier: c.nomFichier, pieces: dedans, retirees, valeurV0 };
  }

  /**
   * Pièces correspondant aux filtres.
   * @param {Filtres} [f]
   */
  function filtrer(f = {}) {
    const tests = DIMENSIONS.filter((d) => filtreActif(f[d.cle])).map((d) => {
      const filtre = /** @type {any[]} */ (f[d.cle]);
      const sorte = SORTES[d.sorte];
      return (/** @type {Piece} */ p) => sorte.teste(d.valeurs(p), filtre);
    });
    return tests.length ? pieces.filter((p) => tests.every((t) => t(p))) : pieces;
  }

  /**
   * Le poids de la sélection est-il une pesée réelle ? Oui si la sélection est faite de catégories pesées
   * entières : aucun autre filtre que la catégorie, et pas de pièces non classées.
   * @param {Filtres} f @param {Categorie[]} categories présentes
   */
  function estPese(f, categories) {
    const autres = DIMENSIONS.some((d) => d.cle !== 'categorie' && filtreActif(f[d.cle]));
    return !autres && categories.length > 0 && categories.every((c) => c in peseesScannees);
  }

  /** Pièces filtrées et leurs totaux. @param {Filtres} f */
  function selection(f) {
    const sel = filtrer(f);
    return { sel, totaux: totaux(sel, estPese(f, [...new Set(sel.map((p) => p.categorie))])) };
  }

  /** @param {Piece[]} sel @param {boolean} kgPese @returns {Totaux} */
  function totaux(sel, kgPese) {
    let valeurV0 = 0, kg = 0;
    for (const p of sel) { valeurV0 += p.prixV0 ?? 0; kg += p.kg; }
    return { pieces: sel.length, valeurV0: Math.round(valeurV0 * 100) / 100, kg: Math.round(kg * 10) / 10, kgPese };
  }

  return {
    filtrer,

    /** Pesées et hypothèses (données d'entrée). */
    referentiel: data.referentiel,

    /** Noms des colonnes du scan, dans l'ordre de la base. */
    colonnesScan: () => [...colonnesScan],

    /** La pièce de cette référence (exacte, casse ignorée). @param {string} ref */
    piece(ref) {
      return parRef.get(ref.trim().toUpperCase()) ?? null;
    },

    /**
     * Reporte un enregistrement sur la pièce : filtres, analyses et recherche en tiennent compte aussitôt.
     * @param {string} ref @param {Partial<import('./saisie.js').Saisie>} changements @param {string | null} modifieLe
     */
    appliquerSaisie(ref, changements, modifieLe) {
      const p = parRef.get(ref.trim().toUpperCase());
      if (!p) return;
      Object.assign(p.saisie, changements);
      p.modifieLe = modifieLe;
      saisies += 1;
    },

    /** Nombre de saisies reportées depuis le chargement. */
    nbSaisies: () => saisies,

    /**
     * Recherche d'un vêtement : la référence exacte (casse ignorée), sinon toutes celles qui contiennent la saisie.
     * @param {string} saisie
     */
    rechercher(saisie) {
      const q = saisie.trim().toUpperCase();
      if (!q) return [];
      const exacte = parRef.get(q);
      return exacte ? [exacte] : pieces.filter((p) => p.ref.toUpperCase().includes(q));
    },

    /** Bales scellées, de la plus récente à la plus ancienne. */
    bales: balesRecentes,

    /** Cartons proposés au choix (bales scellées puis cartons en cours). */
    cartons() {
      return cartons.map(({ id, libelleSelecteur }) => ({ id, libelle: libelleSelecteur }));
    },

    /**
     * Carton désigné par une saisie : son libellé exact, ou un numéro de bale (« 48 », « Bale 48 »). `null` sinon.
     * @param {string} saisie
     */
    trouverCarton(saisie) {
      const s = saisie.trim();
      const exact = cartons.find((c) => c.libelleSelecteur === s || c.valeurFiltre === s);
      if (exact) return exact.id;
      const num = /^(?:bale\s*)?(\d+)$/i.exec(s)?.[1];
      return cartons.find((c) => num != null && c.bale?.serial === Number(num))?.id ?? null;
    },

    /**
     * Contenu d'un carton : ses pièces (ordre de scan), les pièces retirées à la main (soufflées ici puis
     * recatégorisées ailleurs ; comme l'app actuelle, aucune pour un carton en cours) et sa valeur v0.
     * `null` si le carton est inconnu.
     * @param {string} id identifiant renvoyé par `cartons()` ou `trouverCarton()`
     */
    contenuCarton(id) {
      const c = cartons.find((x) => x.id === id);
      if (!c) return null;
      if (!contenus.has(id)) contenus.set(id, calculerContenu(c));
      return contenus.get(id) ?? null;
    },

    /** Contrôle des bales : pièces affectées par l'app face aux items déclarés par Trosort. */
    controleBales() {
      /** @type {Map<number, number>} */
      const affecteesParBale = new Map();
      for (const p of pieces) if (p.bale) affecteesParBale.set(p.bale.serial, (affecteesParBale.get(p.bale.serial) ?? 0) + 1);
      return {
        bales: balesRecentes().map((b) => {
          const affectees = affecteesParBale.get(b.serial) ?? 0;
          return { ...b, affectees, ecart: affectees - b.items };
        }),
        enCours: pieces.filter((p) => !p.bale).length,
      };
    },

    /** Totaux de la sélection. @param {Filtres} [f] @returns {Totaux} */
    resume(f = {}) {
      return selection(f).totaux;
    },

    /** Indicateurs clés de la sélection. @param {Filtres} [f] @returns {Indicateurs} */
    indicateurs(f = {}) {
      const { sel, totaux: t } = selection(f);
      const prix = sel.flatMap((p) => (p.prixV0 == null ? [] : [p.prixV0]));
      const med = mediane(prix);
      return {
        ...t,
        prixMoyen: prix.length ? auCentime(somme(prix) / prix.length) : null,
        prixMedian: med == null ? null : auCentime(med),
        partMarquesConnues: sel.length ? sel.filter((p) => p.marque !== INCONNU).length / sel.length : null,
      };
    },

    /**
     * L'entonnoir de la tonne réelle, en kg pesés (indépendant des filtres : les pesées portent sur toute la tonne).
     * Total → écrémé avant machine (détail, du plus lourd au plus léger) → entrée machine = crème + écrémé machine
     * → chaussures et sacs mis de côté à la main → scanné.
     */
    entonnoir() {
      const ecremeAvantMachine = somme(pesees.ecremeAvantMachine);
      const creme = somme(pesees.creme) + pesees.misDeCote;
      const ecremeMachine = somme(pesees.ecremeMachine);
      return {
        total: ecremeAvantMachine + creme + ecremeMachine,
        ecremeAvantMachine: {
          kg: ecremeAvantMachine,
          detail: Object.entries(pesees.ecremeAvantMachine).map(([libelle, kg]) => ({ libelle, kg })).sort((a, b) => b.kg - a.kg),
        },
        entreeMachine: creme + ecremeMachine,
        creme,
        ecremeMachine,
        misDeCote: pesees.misDeCote,
        scanne: creme + ecremeMachine - pesees.misDeCote,
      };
    },

    /**
     * Poids moyen d'une pièce scannée par catégorie (pesée ÷ pièces scannées), face à l'hypothèse du business model.
     * Les non classées, sans pesée propre (`kgPese` null), prennent le poids moyen de tout le scanné
     * (`kgScanne` ÷ `piecesScannees`). `ecart` : écart relatif à l'hypothèse (+0,31 = 31 % plus lourd).
     * Indépendant des filtres : c'est la base de l'estimation des kg.
     */
    poidsMoyens() {
      const hypothese = hypotheses.poidsMoyenKg;
      return {
        hypothese,
        kgScanne: totalPese,
        piecesScannees: pieces.length,
        misDeCote: pesees.misDeCote,
        lignes: CATEGORIES.map((categorie) => ({
          categorie,
          kgPese: peseesScannees[categorie] ?? null,
          pieces: nbParCategorie[categorie] ?? 0,
          poidsMoyen: poidsMoyen[categorie],
          ecart: poidsMoyen[categorie] / hypothese - 1,
        })),
      };
    },

    /** Totaux par catégorie, toujours dans l'ordre des catégories. @param {Filtres} [f] */
    parCategorie(f = {}) {
      /** @type {Record<string, Piece[]>} */
      const groupes = Object.fromEntries(CATEGORIES.map((c) => [c, []]));
      for (const p of filtrer(f)) groupes[p.categorie].push(p);
      return CATEGORIES.map((categorie) => ({ categorie, ...totaux(groupes[categorie], estPese(f, [categorie])) }));
    },

    /**
     * Valeurs proposées pour un filtre à choix, avec leur nombre de pièces (sur toute la tonne).
     * @param {CleFiltre} cle
     */
    options(cle) {
      const dim = DIMENSION[cle];
      /** @type {Map<string, number>} */
      const n = new Map();
      for (const p of pieces) {
        const v = dim.valeurs(p);
        for (const x of Array.isArray(v) ? v : [v]) if (x != null) n.set(String(x), (n.get(String(x)) ?? 0) + 1);
      }
      if (dim.liste) return dim.liste.map((valeur) => ({ valeur, pieces: n.get(valeur) ?? 0, libelle: valeur }));
      const opts = [...n].map(([valeur, nb]) => ({ valeur, pieces: nb, libelle: libelleValeur(dim, valeur) }));
      if (cle === 'categorie') return opts.sort((a, b) => CATEGORIES.indexOf(/** @type {Categorie} */ (a.valeur)) - CATEGORIES.indexOf(/** @type {Categorie} */ (b.valeur)));
      if (cle === 'type') return opts.sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr')); // groupés par rayon
      if (cle === 'carton') return opts.sort((a, b) => (ordreCartons.get(a.valeur) ?? 0) - (ordreCartons.get(b.valeur) ?? 0));
      return opts.sort((a, b) => b.pieces - a.pieces || a.libelle.localeCompare(b.libelle, 'fr'));
    },

    /** Bornes d'un filtre par plage, sur toute la tonne (null si aucune valeur). @param {CleFiltre} cle */
    bornes(cle) {
      const dim = DIMENSION[cle];
      /** @type {any} */ let min = null;
      /** @type {any} */ let max = null;
      for (const p of pieces) {
        const v = dim.valeurs(p);
        if (v == null || v === '') continue;
        if (min == null || v < min) min = v;
        if (max == null || v > max) max = v;
      }
      return /** @type {[any, any]} */ ([min, max]);
    },

    /**
     * Pastilles des filtres actifs : une par valeur choisie (une par plage), dans l'ordre d'importance.
     * @param {Filtres} f
     * @returns {Pastille[]}
     */
    pastilles(f) {
      return DIMENSIONS.filter((d) => filtreActif(f[d.cle])).flatMap((d) => {
        const filtre = /** @type {any[]} */ (f[d.cle]);
        const sorte = SORTES[d.sorte];
        if (sorte.parValeur) {
          return filtre.map((v) => ({ cle: d.cle, valeur: v, libelle: `${d.libelle} : ${libelleValeur(d, v)}` }));
        }
        return [{ cle: d.cle, libelle: `${d.libelle} : ${sorte.decrit?.(filtre, d.unite)}` }];
      });
    },

    /**
     * Filtres sans la pastille donnée (sa valeur seule, ou toute la plage).
     * @param {Filtres} f @param {Pastille} pastille
     * @returns {Filtres}
     */
    retirer(f, pastille) {
      const reste = /** @type {Record<string, any>} */ ({ ...f });
      const valeurs = pastille.valeur === undefined ? [] : /** @type {any[]} */ (f[pastille.cle]).filter((v) => v !== pastille.valeur);
      if (valeurs.length) reste[pastille.cle] = valeurs;
      else delete reste[pastille.cle];
      return reste;
    },
  };
}
