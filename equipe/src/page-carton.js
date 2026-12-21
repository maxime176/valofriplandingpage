// Page « Contenu carton » : choisir un carton (Bale Serial Number) → les pièces qu'il contient.
// Reprend à l'identique la page de l'app Streamlit (en-tête, 5 indicateurs, liste ou galerie, pièces retirées, export).
import { esc, fmtDateHeure, fmtEur, fmtInt, fmtPrix, lienPiece, lienTrosort, telechargerCsv, urlSure } from './format.js';
import { etiquettesSuivi } from './fiche-suivi.js';
import { textePlateformes } from './saisie.js';

/** @typedef {ReturnType<typeof import('./core.js').createGisement>} Gisement */
/** @typedef {import('./core.js').Piece} Piece */
/** @typedef {NonNullable<ReturnType<Gisement['contenuCarton']>>} Contenu */

/** Carton choisi (null : rien de choisi ; '' : saisie non reconnue) et mode d'affichage, gardés le temps de la session. */
const etat = { carton: /** @type {string | null} */ (null), vue: /** @type {'liste' | 'galerie'} */ ('liste') };

const MOUVEMENT_AJOUT = 'ajoutée à la main';
const REMARQUE_A_VERIFIER = 'scannée juste avant scellage';

/** Étiquettes « ajoutée à la main » et « scannée juste avant scellage » d'une pièce. @param {Piece} p */
const etiquettes = (p) => ({
  mouvement: p.recategorise ? `<span class="tag">${MOUVEMENT_AJOUT}</span>` : '',
  remarque: p.aVerifier ? `<span class="tag tag-alerte">${REMARQUE_A_VERIFIER}</span>` : '',
});

/** @param {Gisement} g */
export function pageCarton(g) {
  const choix = g.cartons().find((c) => c.id === etat.carton);
  return `
    <h1>Contenu carton</h1>
    <p class="lead">Choisissez ou tapez le numéro du carton (Bale Serial Number) pour voir les pièces qu'il contient.</p>
    <form id="cc-form" class="rv-form" autocomplete="off">
      <label for="cc-q">Numéro de carton</label>
      <div class="rv-row">
        <input id="cc-q" list="cc-liste" placeholder="Tapez un numéro, ex. 41" value="${choix ? esc(choix.libelle) : ''}">
        <button type="submit">Afficher</button>
      </div>
      <datalist id="cc-liste">${g.cartons().map((c) => `<option value="${esc(c.libelle)}"></option>`).join('')}</datalist>
    </form>
    <div id="cc-resultat">${resultat(g)}</div>`;
}

/**
 * @param {HTMLElement} root @param {Gisement} g @param {AbortSignal} signal
 */
export function monterCarton(root, g, signal) {
  const input = /** @type {HTMLInputElement} */ (root.querySelector('#cc-q'));
  if (!etat.carton) input.focus();
  const afficher = () => {
    /** @type {HTMLElement} */ (root.querySelector('#cc-resultat')).innerHTML = resultat(g);
  };
  const choisir = () => {
    if (!input.value.trim()) return;
    etat.carton = g.trouverCarton(input.value) ?? '';
    const choix = g.cartons().find((c) => c.id === etat.carton);
    if (choix) input.value = choix.libelle;
    afficher();
  };
  root.querySelector('#cc-form')?.addEventListener('submit', (ev) => { ev.preventDefault(); choisir(); }, { signal });
  input.addEventListener('change', choisir, { signal });
  root.addEventListener('click', (ev) => {
    const cible = /** @type {HTMLElement} */ (ev.target);
    const vue = cible.closest('[data-vue]');
    if (vue instanceof HTMLElement) {
      etat.vue = /** @type {'liste' | 'galerie'} */ (vue.dataset.vue);
      afficher();
      return;
    }
    const c = cible.closest('#cc-export') && etat.carton ? g.contenuCarton(etat.carton) : null;
    if (c) exporter(c);
  }, { signal });
}

/** @param {Gisement} g */
function resultat(g) {
  if (etat.carton === null) return '<p class="info">En attente d\'un numéro de carton.</p>';
  const c = g.contenuCarton(etat.carton);
  if (!c) return '<p class="alerte erreur">Ce carton n\'existe pas dans l\'historique des bales.</p>';
  const entete = c.bale
    ? `Scellée le ${esc(fmtDateHeure(c.bale.scellee))} par ${esc(c.bale.par)} · soufflerie ${c.bale.soufflerie}`
    : 'Pièces scannées après la dernière bale scellée de ce type : elles sont dans le carton en cours de remplissage.';
  const ajoutees = c.pieces.filter((p) => p.recategorise).length;
  return `
    <p class="note">${entete}</p>
    <h2 class="cc-titre">${esc(c.titre)}</h2>
    <section class="kpis kpis-5">
      <div class="kpi"><div class="kpi-label">Pièces</div><div class="kpi-value">${fmtInt.format(c.pieces.length)}</div></div>
      <div class="kpi" title="Contenu enregistré par Trosort, non mis à jour lors des recatégorisations manuelles">
        <div class="kpi-label">Items (Trosort)</div><div class="kpi-value">${c.bale ? fmtInt.format(c.bale.items) : '–'}</div></div>
      <div class="kpi"><div class="kpi-label">Ajoutées</div><div class="kpi-value">${fmtInt.format(ajoutees)}</div></div>
      <div class="kpi"><div class="kpi-label">Retirées</div><div class="kpi-value">${fmtInt.format(c.retirees.length)}</div></div>
      <div class="kpi"><div class="kpi-label">Valeur v0</div><div class="kpi-value">${fmtEur.format(c.valeurV0)}</div></div>
    </section>
    ${c.pieces.length ? `
      <div class="cc-barre">
        <div class="fb-units" role="radiogroup" aria-label="Affichage">
          <button type="button" role="radio" data-vue="liste" aria-checked="${etat.vue === 'liste'}">Liste</button>
          <button type="button" role="radio" data-vue="galerie" aria-checked="${etat.vue === 'galerie'}">Galerie</button>
        </div>
        <button type="button" id="cc-export" class="bouton bouton-inline">Export CSV du carton</button>
      </div>
      ${etat.vue === 'galerie' ? galerie(c.pieces) : liste(c.pieces)}`
      : '<p class="alerte">Aucune pièce affectée à ce carton dans les données.</p>'}
    ${retirees(c.retirees)}`;
}

/**
 * Vue liste des pièces (aussi utilisée par Analyses › Pièces, avec la colonne Carton et le suivi en colonnes).
 * @param {Piece[]} pieces @param {{carton?: boolean, suiviEnColonnes?: boolean}} [opts]
 */
export function liste(pieces, { carton = false, suiviEnColonnes = false } = {}) {
  const enteteSuivi = suiviEnColonnes ? '<th>Condition manuelle</th><th>Étape</th><th>Plateformes</th><th>Kiabi</th>' : '<th>Suivi</th>';
  /** Colonnes de suivi ; la case Kiabi s'enregistre aussitôt (page-analyses.js). @param {Piece} p */
  const celluleSuivi = (p) => (suiviEnColonnes
    ? [p.saisie.condition_manuelle, p.saisie.etape, textePlateformes(p.saisie.plateformes)].map((v) => `<td>${v ? esc(v) : '<span class="muted">–</span>'}</td>`).join('')
      + `<td class="cc-kiabi"><input type="checkbox" data-kiabi="${esc(p.ref)}" aria-label="Kiabi ${esc(p.ref)}"${p.saisie.kiabi ? ' checked' : ''}></td>`
    : `<td>${etiquettesSuivi(p)}</td>`);
  return `
    <div class="table-defile">
      <table class="tableau cc-table">
        <thead><tr><th>Photo</th><th>Référence</th>${carton ? '<th>Carton</th>' : ''}<th>Scannée le</th><th>Catégorie</th><th>Marque</th><th>Taille</th><th>Genre</th>
          <th>Couleurs</th><th>État</th><th>Sorting reason</th><th class="num">Prix v0</th><th class="num">Prix v2</th><th class="num">Défauts</th>
          ${enteteSuivi}<th>Mouvement</th><th>Remarque</th></tr></thead>
        <tbody>${pieces.map((p) => {
          const photo = urlSure(p.photo);
          const { mouvement, remarque } = etiquettes(p);
          return `<tr>
          <td>${photo ? `<a href="${esc(photo)}" target="_blank" rel="noopener" data-visionneuse="${esc(p.ref)}" aria-label="Agrandir la photo de ${esc(p.ref)}"><img class="vignette" src="${esc(photo)}" alt="" loading="lazy"></a>` : ''}</td>
          <td>${lienPiece(p.ref)}</td>${carton ? `<td>${esc(p.carton)}</td>` : ''}
          <td>${esc(fmtDateHeure(p.scanne, true))}</td>
          <td>${esc(p.article)}</td><td>${esc(p.marque)}</td><td>${esc(p.taille)}</td><td>${esc(p.genre)}</td>
          <td>${esc(p.couleursBrutes || '–')}</td><td>${esc(p.etat)}</td><td>${esc(p.sortingReason)}</td>
          <td class="num">${fmtPrix(p.prixV0)}</td><td class="num">${fmtPrix(p.prixV2)}</td><td class="num">${p.nbDefauts}</td>
          ${celluleSuivi(p)}<td>${mouvement}</td><td>${remarque}</td></tr>`;
        }).join('')}</tbody>
      </table>
    </div>`;
}

/**
 * Vue galerie des pièces (aussi utilisée par Analyses › Pièces, avec le carton et la case Kiabi enregistrée aussitôt).
 * @param {Piece[]} pieces @param {{carton?: boolean, kiabi?: boolean}} [opts]
 */
export function galerie(pieces, { carton = false, kiabi = false } = {}) {
  return `<div class="galerie">${pieces.map((p) => {
    const photo = urlSure(p.photo);
    const { mouvement, remarque } = etiquettes(p);
    return `<figure class="galerie-item">
      ${photo ? `<a href="${esc(photo)}" target="_blank" rel="noopener" data-visionneuse="${esc(p.ref)}" aria-label="Agrandir la photo de ${esc(p.ref)}"><img src="${esc(photo)}" alt="Photo de ${esc(p.ref)}" loading="lazy"></a>` : '<div class="sans-photo">Pas de photo</div>'}
      <figcaption>
        <b>${lienPiece(p.ref)}</b>
        <span>${esc(p.article)} · ${esc(p.marque)}</span>
        <span>Taille ${esc(p.taille)}</span>
        ${carton ? `<span class="gal-carton">Carton : ${esc(p.carton)}</span>` : ''}
        ${kiabi ? `<label class="gal-kiabi"><input type="checkbox" data-kiabi="${esc(p.ref)}" aria-label="Kiabi ${esc(p.ref)}"${p.saisie.kiabi ? ' checked' : ''}> Kiabi</label>` : ''}
        ${mouvement}${remarque}
      </figcaption>
    </figure>`;
  }).join('')}</div>`;
}

/** @param {Piece[]} sorties */
function retirees(sorties) {
  if (!sorties.length) return '';
  return `
    <details class="card rv-controle">
      <summary>Pièces retirées de ce carton à la main (${sorties.length}) : soufflées ici puis déplacées</summary>
      <table class="tableau">
        <thead><tr><th>Référence</th><th>Catégorie machine</th><th>Catégorie corrigée</th><th>Carton actuel</th><th>Catégorie</th><th>Marque</th></tr></thead>
        <tbody>${sorties.map((p) => `<tr>
          <td>${lienPiece(p.ref)}</td>
          <td>${esc(p.sortingLabel)}</td><td>${esc(p.sortingReason)}</td><td>${esc(p.carton)}</td>
          <td>${esc(p.article)}</td><td>${esc(p.marque)}</td></tr>`).join('')}</tbody>
      </table>
    </details>`;
}

/** Export CSV du carton (mêmes colonnes que la liste, sans la photo). @param {Contenu} c */
function exporter(c) {
  const entetes = ['Référence', 'Lien Trosort', 'Scannée le', 'Catégorie', 'Marque', 'Taille', 'Genre', 'Couleurs', 'État',
    'Sorting reason', 'Prix v0', 'Prix v2', 'Défauts', 'Mouvement', 'Remarque'];
  const lignes = c.pieces.map((p) => [p.ref, lienTrosort(p.ref), p.scanne, p.article, p.marque, p.taille, p.genre, p.couleursBrutes,
    p.etat, p.sortingReason, p.prixV0, p.prixV2, p.nbDefauts, p.recategorise ? MOUVEMENT_AJOUT : '', p.aVerifier ? REMARQUE_A_VERIFIER : '']);
  telechargerCsv(c.nomFichier, entetes, lignes);
}
