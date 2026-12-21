// Page « Analyses » : onglets par thème, catégories côte à côte dans l'unité choisie.
import {
  analyseDefauts, analyseMarques, croiser, histogrammePrix, matierePrincipale, precisionMachine, ventilationEcreme,
} from './analyses.js';
import { esc, fmtInt, fmtKg, fmtPct, lienTrosort, telechargerCsv } from './format.js';
import { carte, fmtDec, tableCroisee } from './ui.js';
import { galerie, liste } from './page-carton.js';
import { tableExport } from './export-pieces.js';
import { textePlateformes } from './saisie.js';
import { enregistrerEnMasse, enregistrerSaisie } from './supabase.js';

/** @typedef {ReturnType<typeof import('./core.js').createGisement>} Gisement */
/** @typedef {import('./filtres-ui.js').Etat} Etat */
/** @typedef {import('./core.js').Piece} Piece */

const ONGLETS = /** @type {const} */ ([
  ['pieces', 'Pièces'], ['matieres', 'Matières'], ['defauts', 'Défauts'], ['types', 'Types'], ['marques', 'Marques'],
  ['tailles', 'Tailles et genres'], ['prix', 'Prix'], ['machine', 'Précision de la machine'],
]);
/** Nombre de pièces ajoutées à chaque « Afficher plus ». */
const PAR_PAGE = 100;
/** Onglet ouvert et réglages, gardés le temps de la session. */
const etatPage = { onglet: 'pieces', minMarques: 5, cumul: false, vue: /** @type {'liste' | 'galerie'} */ ('liste'), affichees: PAR_PAGE };

/** @param {Gisement} g @param {Etat} etat */
export function pageAnalyses(g, etat) {
  const ps = g.filtrer(etat.filtres);
  etatPage.affichees = PAR_PAGE; // nouvelle sélection : on repart des 100 premières pièces
  return `
    <h1>Analyses</h1>
    <p class="lead">Le gisement thème par thème, les catégories côte à côte. Utilisez les filtres pour isoler une catégorie.</p>
    <div class="onglets-barre">
      <nav class="onglets" role="tablist">${ONGLETS.map(([id, libelle]) =>
        `<button type="button" role="tab" data-onglet="${id}" aria-selected="${etatPage.onglet === id}">${esc(libelle)}</button>`).join('')}</nav>
      <div class="an-exports">
        <button type="button" class="bouton bouton-inline" id="an-export">Export CSV des ${fmtInt.format(ps.length)} pièces filtrées</button>
        <button type="button" class="bouton bouton-inline" id="an-sauvegarde" title="Toutes les pièces, quels que soient les filtres, avec leur saisie : à garder en sauvegarde">Exporter toutes les pièces (CSV)</button>
      </div>
    </div>
    <div id="an-contenu">${contenu(g, etat, ps)}</div>`;
}

/** @param {HTMLElement} root @param {Gisement} g @param {AbortSignal} signal @param {Etat} etat */
export function monterAnalyses(root, g, signal, etat) {
  const afficher = () => {
    for (const b of root.querySelectorAll('[data-onglet]')) b.setAttribute('aria-selected', String(/** @type {HTMLElement} */ (b).dataset.onglet === etatPage.onglet));
    /** @type {HTMLElement} */ (root.querySelector('#an-contenu')).innerHTML = contenu(g, etat, g.filtrer(etat.filtres));
  };
  root.addEventListener('click', (ev) => {
    const cible = /** @type {HTMLElement} */ (ev.target);
    const onglet = cible.closest('[data-onglet]');
    if (onglet instanceof HTMLElement) { etatPage.onglet = /** @type {string} */ (onglet.dataset.onglet); etatPage.affichees = PAR_PAGE; afficher(); }
    const vue = cible.closest('[data-vue]');
    if (vue instanceof HTMLElement) { etatPage.vue = /** @type {'liste' | 'galerie'} */ (vue.dataset.vue); afficher(); }
    if (cible.closest('#an-plus')) { etatPage.affichees += PAR_PAGE; afficher(); }
    if (cible.closest('#an-export')) exporter(g.filtrer(etat.filtres));
    if (cible.closest('#an-sauvegarde')) sauvegarder(g);
    const masse = cible.closest('[data-masse]');
    if (masse instanceof HTMLElement) demanderMasse(root, masse.dataset.masse === 'oui');
    if (cible.closest('#an-masse-annuler')) cacherMasse(root);
    if (cible.closest('#an-masse-confirmer')) appliquerMasse(root, g, etat, afficher);
  }, { signal });
  root.addEventListener('change', (ev) => {
    const el = /** @type {HTMLInputElement} */ (ev.target);
    if (el.id === 'an-min') { etatPage.minMarques = Math.max(1, Number(el.value) || 1); afficher(); }
    if (el.id === 'an-cumul') { etatPage.cumul = el.checked; afficher(); }
    if (el.dataset.kiabi) enregistrerKiabi(root, g, el);
  }, { signal });
}

/**
 * Enregistre aussitôt la case Kiabi d'une ligne de la liste des pièces ; en cas d'échec, la case revient.
 * @param {HTMLElement} root @param {Gisement} g @param {HTMLInputElement} caseKiabi
 */
async function enregistrerKiabi(root, g, caseKiabi) {
  const ref = /** @type {string} */ (caseKiabi.dataset.kiabi);
  const kiabi = caseKiabi.checked;
  const statut = /** @type {HTMLElement} */ (root.querySelector('#an-statut'));
  caseKiabi.disabled = true;
  statut.textContent = 'Enregistrement…';
  try {
    const modifieLe = await enregistrerSaisie(ref, { kiabi });
    g.appliquerSaisie(ref, { kiabi }, modifieLe);
    statut.textContent = `Kiabi enregistré pour ${ref}`;
    signalerSaisies();
  } catch (e) {
    caseKiabi.checked = !kiabi;
    statut.textContent = e instanceof Error ? e.message : String(e);
  } finally {
    caseKiabi.disabled = false;
  }
}

/** Prévient l'application que des saisies ont changé : la barre de filtres recompte (app.js). */
const signalerSaisies = () => document.dispatchEvent(new CustomEvent('valofrip:saisies'));

/** « la pièce » ou « les 12 pièces ». @param {number} n */
const lesPieces = (n) => (n === 1 ? 'la pièce' : `les ${fmtInt.format(n)} pièces`);
/** « 1 pièce », « 12 pièces ». @param {number} n */
const nPieces = (n) => `${fmtInt.format(n)} pièce${n > 1 ? 's' : ''}`;

/** Valeur Kiabi en attente de confirmation (null : rien en attente). */
let masseEnAttente = /** @type {boolean | null} */ (null);

/** Demande confirmation avant de cocher (ou décocher) Kiabi pour toutes les pièces filtrées. @param {HTMLElement} root @param {boolean} kiabi */
function demanderMasse(root, kiabi) {
  masseEnAttente = kiabi;
  const boite = /** @type {HTMLElement} */ (root.querySelector('#an-masse'));
  const n = Number(boite.dataset.nombre);
  boite.querySelector('.an-masse-texte').textContent = `${kiabi ? 'Cocher' : 'Décocher'} Kiabi pour ${lesPieces(n)} filtrée${n > 1 ? 's' : ''} ?`;
  boite.hidden = false;
}

/** @param {HTMLElement} root */
function cacherMasse(root) {
  masseEnAttente = null;
  /** @type {HTMLElement} */ (root.querySelector('#an-masse')).hidden = true;
}

/**
 * Coche (ou décoche) Kiabi pour toutes les pièces filtrées ; seules celles à changer sont envoyées, par lots.
 * Si un lot échoue, les lots déjà enregistrés restent et le message dit combien.
 * @param {HTMLElement} root @param {Gisement} g @param {Etat} etat @param {() => void} afficher
 */
async function appliquerMasse(root, g, etat, afficher) {
  const kiabi = masseEnAttente;
  if (kiabi === null) return;
  const aChanger = g.filtrer(etat.filtres).filter((p) => p.saisie.kiabi !== kiabi).map((p) => p.ref);
  const verbe = kiabi ? 'coché' : 'décoché';
  /** @param {string} texte */
  const dire = (texte) => { /** @type {HTMLElement} */ (root.querySelector('#an-statut')).textContent = texte; };
  cacherMasse(root);
  if (!aChanger.length) return dire(`Rien à changer : Kiabi est déjà ${verbe} pour toutes ces pièces`);
  for (const b of root.querySelectorAll('[data-masse]')) /** @type {HTMLButtonElement} */ (b).disabled = true;
  dire(`Enregistrement de ${nPieces(aChanger.length)}…`);
  let faites = 0;
  let message = `Kiabi ${verbe} pour ${nPieces(aChanger.length)}`;
  try {
    await enregistrerEnMasse(aChanger, { kiabi }, (lignes) => {
      for (const l of lignes) g.appliquerSaisie(l.ref, { kiabi }, l.modifie_le);
      faites += lignes.length;
    });
  } catch (e) {
    message = `Enregistrement interrompu : Kiabi ${verbe} pour ${nPieces(faites)} sur ${aChanger.length}. ${e instanceof Error ? e.message : String(e)}`;
  }
  afficher();
  dire(message);
  if (faites) signalerSaisies();
}

/**
 * Tableau croisé avec son camembert (colonne Total en pièces et en kg, poids estimés).
 * @param {Piece[]} ps @param {Parameters<typeof croiser>[1]} cle @param {import('./core.js').Unite} u
 * @param {{titre: string, limite?: number}} opts
 */
function tableAvecCamembert(ps, cle, u, opts) {
  /** @param {'pieces' | 'kg'} unite */
  const total = (unite) => croiser(ps, cle, unite).lignes.map((l) => ({ libelle: l.valeur, valeur: l.total, estime: unite === 'kg' }));
  return tableCroisee(croiser(ps, cle, u), u, { ...opts, camembert: { pieces: total('pieces'), kg: total('kg') } });
}

/** @param {Gisement} g @param {Etat} etat @param {Piece[]} ps */
function contenu(g, etat, ps) {
  const u = etat.unite;
  if (!ps.length) return '<p class="info">Aucune pièce ne correspond aux filtres.</p>';
  switch (etatPage.onglet) {
    case 'pieces': return pieces(ps);
    case 'defauts': return defauts(ps);
    case 'types': return carte('Types de vêtements', tableAvecCamembert(ps, (p) => p.type, u, { titre: 'Rayon › catégorie', limite: 25 }));
    case 'marques': return marques(ps, u);
    case 'tailles': return carte('Genres', tableAvecCamembert(ps, (p) => p.genre, u, { titre: 'Genre' }))
      + carte('Tailles', tableAvecCamembert(ps, (p) => p.taille, u, { titre: 'Taille', limite: 25 }));
    case 'prix': return prix(ps);
    case 'machine': return machine(ps);
    default: return matieres(g, ps, u);
  }
}

/** @param {Gisement} g @param {Piece[]} ps @param {import('./core.js').Unite} u */
function matieres(g, ps, u) {
  const v = ventilationEcreme(g);
  const ventil = `
    <span class="tag">estimé à partir du scan</span>
    <div class="defile"><table class="tableau">
      <thead><tr><th>Débouché</th><th class="num">Pièces</th><th class="num">kg estimés</th><th class="num">Part estimée</th><th class="num">Hypothèse</th></tr></thead>
      <tbody>${v.lignes.map((l) => `<tr><td>${esc(l.debouche)}</td><td class="num">${fmtInt.format(l.pieces)}</td>
        <td class="num">${l.debouche.startsWith('Denim') ? '' : '≈ '}${fmtKg.format(l.kg)} kg</td><td class="num">${fmtPct.format(l.part)}</td>
        <td class="num">${fmtPct.format(l.hypothese)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Total écrémé machine</td><td></td><td class="num">${fmtKg.format(v.totalKg)} kg</td><td></td><td></td></tr></tfoot>
    </table></div>
    <p class="note">Denim : pesée réelle de ${fmtKg.format(v.denimPeseKg)} kg, alors que le scan ne détecte que ${fmtInt.format(v.denimDetectePieces)} pièces de denim
      (≈ ${fmtKg.format(v.denimDetecteKg)} kg au poids moyen de l'écrémé) : écart de ${fmtKg.format(v.denimPeseKg - v.denimDetecteKg)} kg, du denim mal étiqueté par la machine.
      Les autres débouchés se partagent les ${fmtKg.format(v.totalKg - v.denimPeseKg)} kg restants au prorata de leurs pièces. L'enfouissement n'est pas détectable au scan.
      Toute la tonne (les filtres ne s'appliquent pas à la ventilation).</p>`;
  return carte('Matière principale', tableAvecCamembert(ps, matierePrincipale, u, { titre: 'Matière principale' }))
    + carte('Chaque matière citée', tableCroisee(croiser(ps, (p) => p.matieres.length ? p.matieres : ['Inconnue'], u), u, { titre: 'Matière' }),
      '(une pièce compte pour chacune de ses matières)')
    + carte('Ventilation de l’écrémé machine par débouché', ventil);
}

/** Les pièces filtrées, en liste ou en galerie (prévisualisation de l'export CSV), par paquets de 100. @param {Piece[]} ps */
function pieces(ps) {
  const tri = [...ps].sort((a, b) => (a.scanne < b.scanne ? -1 : a.scanne > b.scanne ? 1 : 0));
  const vues = tri.slice(0, etatPage.affichees);
  const reste = tri.length - vues.length;
  return `
    <section class="card">
      <div class="cc-barre">
        <h2>${fmtInt.format(ps.length)} pièces <span class="muted">(ordre de scan)</span></h2>
        <span id="an-statut" class="muted" role="status"></span>
        <div class="an-masse-boutons">
          <button type="button" class="bouton bouton-inline" data-masse="oui">Cocher Kiabi pour ${lesPieces(ps.length)}</button>
          <button type="button" class="bouton bouton-inline" data-masse="non">Décocher Kiabi pour ${lesPieces(ps.length)}</button>
        </div>
        <div class="fb-units" role="radiogroup" aria-label="Affichage">
          <button type="button" role="radio" data-vue="liste" aria-checked="${etatPage.vue === 'liste'}">Liste</button>
          <button type="button" role="radio" data-vue="galerie" aria-checked="${etatPage.vue === 'galerie'}">Galerie</button>
        </div>
      </div>
      <div id="an-masse" class="alerte an-masse" data-nombre="${ps.length}" hidden>
        <span class="an-masse-texte"></span>
        <button type="button" class="bouton bouton-inline" id="an-masse-confirmer">Confirmer</button>
        <button type="button" class="bouton bouton-inline" id="an-masse-annuler">Annuler</button>
      </div>
      ${etatPage.vue === 'galerie' ? galerie(vues, { carton: true, kiabi: true }) : liste(vues, { carton: true, suiviEnColonnes: true })}
      ${reste > 0 ? `<p class="plus"><button type="button" class="bouton bouton-inline" id="an-plus">Afficher ${fmtInt.format(Math.min(PAR_PAGE, reste))} pièces de plus</button>
        <span class="muted">${fmtInt.format(vues.length)} affichées sur ${fmtInt.format(tri.length)}</span></p>` : ''}
    </section>`;
}

/** @param {Piece[]} ps */
function defauts(ps) {
  const d = analyseDefauts(ps);
  const types = `
    <div class="defile"><table class="tableau">
      <thead><tr><th>Défaut</th><th class="num">Occurrences</th>${d.categories.map((c) => `<th class="num">${esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${d.parType.map((t) => `<tr><td>${esc(t.libelle)}</td><td class="num">${fmtInt.format(t.occurrences)}</td>
        ${d.categories.map((c) => {
          const n = d.parCategorie.find((x) => x.categorie === c)?.pieces ?? 0;
          return `<td class="num">${fmtInt.format(t.touchees[c])} <span class="muted">${fmtPct.format(n ? t.touchees[c] / n : 0)}</span></td>`;
        }).join('')}</tr>`).join('')}</tbody>
    </table></div>
    <p class="note">Par catégorie : pièces touchées par ce défaut et part des pièces de la catégorie.</p>`;
  const synthese = `
    <div class="defile"><table class="tableau">
      <thead><tr><th>Catégorie</th><th class="num">Pièces</th><th class="num">Pièces avec défaut</th><th class="num">Défauts par pièce</th></tr></thead>
      <tbody>${d.parCategorie.map((c) => `<tr><td>${esc(c.categorie)}</td><td class="num">${fmtInt.format(c.pieces)}</td>
        <td class="num">${fmtPct.format(c.partTouchee)}</td><td class="num">${fmtDec.format(c.defautsParPiece)}</td></tr>`).join('')}</tbody>
    </table></div>`;
  /** @param {typeof d.parPrix} rows @param {string} titre */
  const selon = (rows, titre) => `
    <div class="defile"><table class="tableau">
      <thead><tr><th>${esc(titre)}</th><th class="num">Pièces</th><th class="num">Pièces avec défaut</th><th class="num">Défauts par pièce</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td>${esc(r.valeur)}</td><td class="num">${fmtInt.format(r.pieces)}</td>
        <td class="num">${fmtPct.format(r.partTouchee)}</td><td class="num">${fmtDec.format(r.defautsParPiece)}</td></tr>`).join('')}</tbody>
    </table></div>`;
  return carte('Défauts par catégorie', synthese) + carte('Types de défauts', types)
    + `<div class="ca-grille">${carte('Selon le prix v0', selon(d.parPrix, 'Tranche de prix'))}${carte('Selon l’état', selon(d.parEtat, 'État'))}</div>`;
}

/** @param {Piece[]} ps @param {import('./core.js').Unite} u */
function marques(ps, u) {
  const m = analyseMarques(ps, etatPage.minMarques);
  const classement = `
    <label class="reglage">Minimum de pièces par marque <input type="number" id="an-min" min="1" value="${etatPage.minMarques}"></label>
    <div class="defile"><table class="tableau">
      <thead><tr><th>Marque</th><th>Brand tier</th><th class="num">Pièces</th><th class="num">Prix v0 moyen</th></tr></thead>
      <tbody>${m.classement.slice(0, 30).map((x) => `<tr><td>${esc(x.marque)}</td><td>${esc(x.brandTier)}</td><td class="num">${fmtInt.format(x.pieces)}</td>
        <td class="num">${x.prixMoyen == null ? '–' : `${fmtDec.format(x.prixMoyen)} €`}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Aucune marque avec autant de pièces.</td></tr>'}</tbody>
    </table></div>`;
  return carte('Marques les plus présentes', tableAvecCamembert(ps.filter((p) => p.marque !== 'Inconnu'), (p) => p.marque, u, { titre: 'Marque', limite: 20 }),
      `(${fmtInt.format(m.inconnues)} pièces sans marque reconnue exclues)`)
    + carte('Marques les mieux valorisées', classement, '(prix v0 moyen)')
    + carte('Brand tier', tableAvecCamembert(ps, (p) => p.brandTier, u, { titre: 'Brand tier' }));
}

/** @param {Piece[]} ps */
function prix(ps) {
  const h = histogrammePrix(ps);
  const max = Math.max(...h.barres.map((b) => (etatPage.cumul ? b.cumul : b.pieces)), 1);
  const histo = `
    <label class="reglage"><input type="checkbox" id="an-cumul" ${etatPage.cumul ? 'checked' : ''}> Cumulé</label>
    <div class="histo" role="img" aria-label="Histogramme des prix v0">
      ${h.barres.map((b) => {
        const v = etatPage.cumul ? b.cumul : b.pieces;
        return `<span class="histo-barre" style="height:${(v / max) * 100}%" title="${b.prixBas} – ${b.prixBas + 1} € : ${fmtInt.format(v)} pièces"></span>`;
      }).join('')}
    </div>
    <div class="histo-axe"><span>0 €</span><span>${h.barres.length} €</span></div>
    <p class="note">Prix v0 par pas de 1 € (survolez une barre pour le détail). ${h.sansPrix ? `${fmtInt.format(h.sansPrix)} pièces sans prix v0 non comptées.` : ''}</p>`;
  return carte('Histogramme des prix', histo);
}

/** @param {Piece[]} ps */
function machine(ps) {
  const m = precisionMachine(ps);
  const table = `
    <div class="defile"><table class="tableau croise">
      <thead><tr><th>Machine ↓ / corrigée →</th>${m.corrigees.map((c) => `<th class="num">${esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${m.machines.map((l) => `<tr><td>${esc(l)}</td>${m.corrigees.map((c) => {
        const n = m.cellules[l][c];
        return `<td class="num${l === c ? ' diag' : ''}">${n ? fmtInt.format(n) : '<span class="muted">·</span>'}</td>`;
      }).join('')}</tr>`).join('')}</tbody>
    </table></div>
    <p class="note">${fmtInt.format(m.reclassees)} pièces sur ${fmtInt.format(m.total)} (${fmtPct.format(m.total ? m.reclassees / m.total : 0)}) ont une catégorie corrigée
      différente de la catégorie machine. En gras : pièces laissées dans leur catégorie machine.</p>`;
  return carte('Précision de la machine', table, '(catégorie machine × catégorie corrigée, en pièces)');
}

/** Export CSV des pièces filtrées, avec le lien Trosort. @param {Piece[]} ps */
function exporter(ps) {
  telechargerCsv('pieces_filtrees.csv',
    ['Référence', 'Lien Trosort', 'Catégorie', 'Sorting reason', 'Type', 'Marque', 'Brand tier', 'Taille', 'Genre', 'Matières', 'Couleurs', 'État',
      'Prix v0', 'Prix v2', 'Confiance', 'Défauts', 'Carton', 'Scannée le', 'Condition manuelle', 'Étape', 'Plateformes', 'Vendu sur',
      'Prix publication', 'Kiabi'],
    ps.map((p) => [p.ref, lienTrosort(p.ref), p.categorie, p.sortingReason, p.type, p.marque, p.brandTier, p.taille, p.genre, p.matieres.join(', '),
      p.couleurs.join(', '), p.etat, p.prixV0, p.prixV2, p.confiance, p.nbDefauts, p.carton, p.scanne, p.saisie.condition_manuelle,
      p.saisie.etape, textePlateformes(p.saisie.plateformes), p.saisie.vendu_sur, p.saisie.prix_publication, p.saisie.kiabi ? 'oui' : 'non']));
}

/** Export de sauvegarde : toutes les pièces avec leur saisie, noms de colonnes de la base, daté du jour. @param {Gisement} g */
function sauvegarder(g) {
  const { entetes, lignes } = tableExport(g);
  const jour = new Date().toLocaleDateString('sv-SE'); // aaaa-mm-jj, heure locale
  telechargerCsv(`pieces_sauvegarde_${jour}.csv`, entetes, lignes);
}
