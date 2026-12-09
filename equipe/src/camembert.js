// Camemberts des tableaux de répartition : calcul des parts et dessin SVG, sans bibliothèque.
// Aucun accès au DOM : le HTML produit est testé tel quel dans Node.
import { esc } from './format.js';

/** Place d'un libellé dans un ordre fixe ; un libellé absent passe après les autres. @param {readonly string[]} ordre @param {string} libelle */
const rang = (ordre, libelle) => (ordre.includes(libelle) ? ordre.indexOf(libelle) : ordre.length);

/** Nombre maximal de parts, « Autres » compris. */
const PARTS_MAX = 6;
const AUTRES = 'Autres';

/** @typedef {{libelle: string, valeur: number, estime?: boolean}} Item */
/** @typedef {Item & {part: number, regroupe?: boolean}} Part */

/**
 * Parts du camembert, de la plus grande à la plus petite ; au-delà de 6, les plus petites forment « Autres ».
 * Avec `ordre`, les parts suivent cet ordre (au plus 6 libellés) au lieu d'être triées.
 * @param {Item[]} items @param {readonly string[]} [ordre]
 * @returns {Part[]}
 */
export function partsCamembert(items, ordre) {
  const positives = items.filter((i) => i.valeur > 0);
  const tries = ordre ? positives.sort((a, b) => rang(ordre, a.libelle) - rang(ordre, b.libelle)) : positives.sort((a, b) => b.valeur - a.valeur);
  const gardees = tries.length > PARTS_MAX ? tries.slice(0, PARTS_MAX - 1) : tries;
  const reste = tries.slice(gardees.length).reduce((s, i) => s + i.valeur, 0);
  const regroupees = tries.slice(gardees.length);
  const parts = reste > 0
    ? [...gardees, { libelle: AUTRES, valeur: reste, regroupe: true, estime: regroupees.some((i) => i.estime) }] : gardees;
  const total = parts.reduce((s, p) => s + p.valeur, 0);
  return parts.map((p) => ({ ...p, part: total ? p.valeur / total : 0 }));
}

// Au-delà, les extrémités de l'arc se confondent et SVG ne le dessine pas : on trace un disque plein.
const PART_PLEINE = 0.9999;
/** Couleurs des parts, dans l'ordre ; le regroupement « Autres » est toujours gris. */
const COULEURS = ['#1B365D', '#3B7A87', '#74A782', '#C9A227', '#A23B3B', '#8E6C8A'];
const GRIS_AUTRES = '#B8C2CC';

/** Pourcentage à une décimale au plus, ex. « 16,7 % ». @param {number} part */
const pct = (part) => `${(Math.round(part * 1000) / 10).toLocaleString('fr-FR')} %`;

/** Point du cercle unité à une fraction de tour, en partant de midi. @param {number} f */
const point = (f) => {
  const a = 2 * Math.PI * f - Math.PI / 2;
  return `${Math.cos(a).toFixed(6)} ${Math.sin(a).toFixed(6)}`;
};

/**
 * Camembert SVG avec sa légende (libellé, valeur, pourcentage). Vide si aucune valeur positive.
 * @param {Item[]} items @param {(v: number, item: Item) => string} fmt écrit la valeur d'une part dans l'unité du tableau
 * @param {string} titre ce que montrent les parts, pour le libellé accessible
 * @param {{ordre?: readonly string[]}} [options] `ordre` : place et couleur fixes par libellé, pour comparer plusieurs camemberts
 */
export function camembert(items, fmt, titre, { ordre } = {}) {
  const parts = partsCamembert(items, ordre);
  if (!parts.length) return '';
  const couleur = (/** @type {Part} */ p, /** @type {number} */ i) =>
    (p.regroupe ? GRIS_AUTRES : COULEURS[(ordre ? rang(ordre, p.libelle) : i) % COULEURS.length]);
  let debut = 0;
  const formes = parts.map((p, i) => {
    const bulle = `<title>${esc(p.libelle)} : ${esc(fmt(p.valeur, p))} (${pct(p.part)})</title>`;
    if (p.part >= PART_PLEINE) return `<circle cx="0" cy="0" r="1" fill="${couleur(p, i)}">${bulle}</circle>`;
    const fin = debut + p.part;
    const d = `M 0 0 L ${point(debut)} A 1 1 0 ${p.part > 0.5 ? 1 : 0} 1 ${point(fin)} Z`;
    debut = fin;
    return `<path d="${d}" fill="${couleur(p, i)}">${bulle}</path>`;
  });
  const libelle = `${titre} : ${parts.map((p) => `${p.libelle} ${pct(p.part)}`).join(', ')}`;
  return `
    <figure class="camembert">
      <svg viewBox="-1.05 -1.05 2.1 2.1" role="img" aria-label="${esc(libelle)}">${formes.join('')}</svg>
      <ul class="cam-legende">${parts.map((p, i) => `<li><span class="cam-puce" style="background:${couleur(p, i)}"></span>
        <span class="cam-libelle">${esc(p.libelle)}</span> <span class="cam-valeur">${esc(fmt(p.valeur, p))}</span> <span class="muted">${pct(p.part)}</span></li>`).join('')}</ul>
    </figure>`;
}
