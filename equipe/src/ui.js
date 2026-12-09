// Briques d'affichage partagées par les pages d'analyse (aucune règle métier).
import { esc, fmtEur, fmtInt, fmtKg, fmtPct } from './format.js';
import { camembert } from './camembert.js';
import { uniteCamembert } from './camembert-ui.js';

/** @typedef {import('./core.js').Unite} Unite */
/** @typedef {import('./camembert.js').Item} Item */
/** Les parts d'un camembert dans chacune de ses unités. @typedef {{pieces: Item[], kg: Item[]}} PartsUnites */

/** Une valeur dans l'unité choisie ; un poids est toujours estimé ici (somme de poids moyens). @param {number} v @param {Unite} u */
export const fmtUnite = (v, u) => (u === 'kg' ? `≈ ${fmtKg.format(v)} kg` : u === 'eur' ? fmtEur.format(v) : fmtInt.format(v));

/** Nombre décimal court. */
export const fmtDec = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

/**
 * Tableau croisé valeur × catégorie : valeur dans l'unité et part de la colonne.
 * Avec `camembert` (la colonne Total en pièces et en kg), le camembert est dessiné à côté.
 * @param {ReturnType<typeof import('./analyses.js').croiser>} c @param {Unite} unite
 * @param {{titre: string, limite?: number, camembert?: PartsUnites}} opts
 */
export function tableCroisee(c, unite, { titre, limite = 15, camembert: parts }) {
  if (!c.lignes.length) return '<p class="info">Aucune pièce dans la sélection.</p>';
  const lignes = c.lignes.slice(0, limite);
  const tableau = `
    <div class="defile"><table class="tableau croise">
      <thead><tr><th>${esc(titre)}</th>${c.categories.map((cat) => `<th class="num">${esc(cat)}</th>`).join('')}<th class="num">Total</th></tr></thead>
      <tbody>${lignes.map((l) => `<tr><td>${esc(l.valeur)}</td>${c.categories.map((cat) => {
        const v = l.parCategorie[cat];
        const p = c.totalCategorie[cat] ? v / c.totalCategorie[cat] : 0;
        return `<td class="num">${v ? `${fmtUnite(v, unite)} <span class="muted">${fmtPct.format(p)}</span>` : '<span class="muted">–</span>'}</td>`;
      }).join('')}<td class="num"><b>${fmtUnite(l.total, unite)}</b></td></tr>`).join('')}</tbody>
    </table></div>`;
  return `
    ${parts ? avecCamembert(tableau, parts, unite, titre) : tableau}
    ${c.lignes.length > limite ? `<p class="note">${c.lignes.length - limite} autres valeurs non affichées.</p>` : ''}
    ${unite === 'kg' ? '<p class="note">≈ : poids estimé au poids moyen de la catégorie.</p>' : ''}`;
}

/**
 * Un tableau et, à sa droite (dessous sur écran étroit), le camembert des mêmes valeurs avec son sélecteur Pièces / kg.
 * @param {string} tableau @param {PartsUnites} parts @param {Unite} unite unité globale @param {string} titre
 */
export function avecCamembert(tableau, parts, unite, titre) {
  return `<div class="ca-duo"><div class="ca-duo-table">${tableau}</div>${camembertUnites(parts, unite, titre)}</div>`;
}

const UNITES_CAMEMBERT = /** @type {const} */ ([['pieces', 'Pièces'], ['kg', 'kg']]);

/** Écrit la valeur d'une part ; ≈ devant une valeur estimée. @param {'pieces' | 'kg'} u */
const fmtPart = (u) => (/** @type {number} */ v, /** @type {Item} */ item) =>
  `${item.estime ? '≈ ' : ''}${u === 'kg' ? `${fmtKg.format(v)} kg` : fmtInt.format(v)}`;

/**
 * Camembert avec son sélecteur Pièces / kg (choix propre au camembert, remis à l'unité globale quand elle change).
 * Les deux versions sont dessinées ; le sélecteur affiche l'une ou l'autre (camembert-ui.js).
 * @param {PartsUnites} parts @param {Unite} unite unité globale @param {string} titre identifie aussi le camembert
 * @param {{ordre?: readonly string[]}} [options] voir `camembert`
 */
export function camembertUnites(parts, unite, titre, options = {}) {
  const actuelle = uniteCamembert(titre, unite);
  const estime = parts.kg.some((i) => i.estime);
  return `<div class="cam-bascule" data-cam="${esc(titre)}">
    <div class="fb-units cam-unites" role="radiogroup" aria-label="Unité du camembert">${UNITES_CAMEMBERT.map(([id, libelle]) =>
      `<button type="button" role="radio" data-cam-unite="${id}" aria-checked="${id === actuelle}">${libelle}</button>`).join('')}</div>
    ${UNITES_CAMEMBERT.map(([id]) => `<div data-cam-variante="${id}"${id === actuelle ? '' : ' hidden'}>${camembert(parts[id], fmtPart(id), titre, options)}
      ${id === 'kg' && estime ? '<p class="note">≈ : poids estimé au poids moyen de la catégorie.</p>' : ''}</div>`).join('')}
  </div>`;
}

/**
 * Barres horizontales simples.
 * @param {{libelle: string, valeur: number, texte: string}[]} items
 */
export function barres(items) {
  const max = Math.max(...items.map((i) => i.valeur), 0) || 1;
  return `<table class="bars"><tbody>${items.map((i) => `<tr><th scope="row">${esc(i.libelle)}</th>
    <td class="bar-cell"><span class="bar" style="width:${(i.valeur / max) * 100}%"></span></td>
    <td class="num">${i.texte}</td></tr>`).join('')}</tbody></table>`;
}

/** @param {string} titre @param {string} contenu @param {string} [sous] */
export const carte = (titre, contenu, sous = '') =>
  `<section class="card"><h2>${esc(titre)}${sous ? ` <span class="muted">${esc(sous)}</span>` : ''}</h2>${contenu}</section>`;
