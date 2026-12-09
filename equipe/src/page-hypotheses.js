// Page « Hypothèses vs réel » : chaque hypothèse de l'Excel face au réel de toute la tonne.
import { hypothesesVsReel } from './analyses.js';
import { repartitionSources } from './repartition-sources.js';
import { esc, fmtEur, fmtInt, fmtKg, fmtPct } from './format.js';
import { camembertUnites, carte } from './ui.js';

/** @typedef {ReturnType<typeof import('./core.js').createGisement>} Gisement */
/** @typedef {import('./analyses.js').LigneHypothese} LigneHypothese */
/** @typedef {import('./repartition-sources.js').PartSource} PartSource */
/** @typedef {import('./repartition-sources.js').SourceRepartition} SourceRepartition */
/** @typedef {import('./core.js').Unite} Unite */

const SOURCES = /** @type {const} */ ([['hypothese', 'Hypothèse'], ['scan', 'Scan'], ['vente', 'Vente']]);
/** Source des camemberts, gardée le temps de la session. */
const etatPage = { source: /** @type {SourceRepartition} */ ('hypothese') };

const fmtPts = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1, signDisplay: 'exceptZero' });
const fmtRel = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0, signDisplay: 'exceptZero' });

/** @param {number} v @param {string} unite */
function valeur(v, unite) {
  if (unite === '%') return fmtPct.format(v);
  if (unite === 'kg') return `${fmtKg.format(v)} kg`;
  if (unite === 'g') return `${fmtInt.format(Math.round(v))} g`;
  if (unite === '€') return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(v);
  return `${fmtInt.format(v)} pièces`;
}

/** @param {LigneHypothese} l */
function ecart(l) {
  if (l.unite === '%') return `${fmtPts.format(l.ecart * 100)} pts`;
  if (l.unite === '€') return `${fmtPts.format(l.ecart)} €`;
  if (l.unite === 'pièces') return fmtPts.format(l.ecart);
  return `${fmtPts.format(l.ecart)} ${l.unite}`;
}

/**
 * Camembert d'une répartition, en pièces et en kg. `ordre` fixe la place et la couleur de chaque part,
 * le même pour les deux camemberts : Premium a la même couleur partout. Vue Vente sans aucune vente : un message.
 * @param {string} titre @param {PartSource[]} parts @param {Unite} unite @param {string[]} ordre
 */
function camembertSource(titre, parts, unite, ordre) {
  if (etatPage.source === 'vente' && parts.every((p) => p.pieces === 0)) return `<div class="cam-source"><h3>${esc(titre)}</h3><p class="info">Aucune pièce vendue pour l’instant.</p></div>`;
  const enUnite = { pieces: parts.map((p) => ({ libelle: p.libelle, valeur: p.pieces, estime: p.estimePieces })),
    kg: parts.map((p) => ({ libelle: p.libelle, valeur: p.kg, estime: p.estimeKg })) };
  return `<div class="cam-source"><h3>${esc(titre)}</h3>${camembertUnites(enUnite, unite, titre, { ordre })}</div>`;
}

/** La tonne et la crème selon la source choisie. @param {Gisement} g @param {Unite} unite */
function repartitionParSource(g, unite) {
  const r = repartitionSources(g);
  const s = etatPage.source;
  const ordre = r.tonne[s].map((p) => p.libelle);
  return `
    <div class="fb-units" role="radiogroup" aria-label="Source">${SOURCES.map(([id, libelle]) =>
      `<button type="button" role="radio" data-source="${id}" aria-checked="${id === s}">${esc(libelle)}</button>`).join('')}</div>
    <div class="cam-paire">${camembertSource('Toute la tonne', r.tonne[s], unite, ordre)}${camembertSource('La crème', r.creme[s], unite, ordre)}</div>
    <p class="note">Hypothèse : Excel « Objectif test », premium corrigé, pièces au poids moyen de l'hypothèse.
      Scan : pesées et pièces scannées (≈ : écrémé avant machine estimé au poids moyen du scanné, chaussures et sacs mis de côté exclus).
      Vente : pièces à l'étape « vendu », kg estimés au poids moyen de leur catégorie.</p>`;
}

/** @param {HTMLElement} root @param {Gisement} g @param {AbortSignal} signal @param {import('./filtres-ui.js').Etat} etat */
export function monterHypotheses(root, g, signal, etat) {
  root.addEventListener('click', (ev) => {
    const b = /** @type {HTMLElement} */ (ev.target).closest('[data-source]');
    if (!(b instanceof HTMLElement)) return;
    etatPage.source = /** @type {SourceRepartition} */ (b.dataset.source);
    /** @type {HTMLElement} */ (root.querySelector('#hyp-repartition')).innerHTML = repartitionParSource(g, etat.unite);
    /** @type {HTMLElement | null} */ (root.querySelector(`[data-source="${etatPage.source}"]`))?.focus(); // le clavier garde sa place
  }, { signal });
}

/** @param {Gisement} g @param {import('./filtres-ui.js').Etat} etat */
export function pageHypotheses(g, etat) {
  const { lignes, seuils, seuilPremium, seuilMilieu } = hypothesesVsReel(g);
  const groupes = [...new Set(lignes.map((l) => l.groupe))];
  const table = `
    <div class="defile"><table class="tableau hyp">
      <thead><tr><th>Hypothèse</th><th class="num">Excel</th><th class="num">Réel</th><th class="num">Écart</th><th class="num">Écart en %</th><th>Source du réel</th></tr></thead>
      ${groupes.map((gr) => `<tbody><tr class="groupe"><th colspan="6">${esc(gr)}</th></tr>
        ${lignes.filter((l) => l.groupe === gr).map((l) => {
          const sens = Math.abs(l.ecartRelatif ?? 0) < 0.05 ? 'egal' : l.ecart > 0 ? 'haut' : 'bas';
          return `<tr><td>${esc(l.libelle)}${l.note ? `<div class="note-ligne">${esc(l.note)}</div>` : ''}</td>
            <td class="num">${valeur(l.hypothese, l.unite)}</td><td class="num"><b>${valeur(l.reel, l.unite)}</b></td>
            <td class="num"><span class="sens ${sens}">${sens === 'haut' ? '▲' : sens === 'bas' ? '▼' : '='}</span> ${ecart(l)}</td>
            <td class="num">${l.ecartRelatif == null ? '–' : fmtRel.format(l.ecartRelatif)}</td>
            <td><span class="source source-${l.source === 'pesée' ? 'pesee' : l.source}">${esc(l.source === 'scan' ? 'comptage de scan' : l.source)}</span></td></tr>`;
        }).join('')}</tbody>`).join('')}
    </table></div>
    <p class="note">▲ réel au-dessus de l'hypothèse, ▼ en dessous, = écart de moins de 5 %. Pour un pourcentage, l'écart est en points.
      Ces chiffres portent sur toute la tonne : les filtres ne s'appliquent pas à cette page.</p>`;
  const tableSeuils = `
    <div class="defile"><table class="tableau">
      <thead><tr><th>Catégorie</th><th class="num">Pièces</th><th class="num">≥ ${seuilPremium} € (seuil premium)</th><th class="num">≥ ${seuilMilieu} € (seuil milieu de gamme)</th></tr></thead>
      <tbody>${seuils.map((s) => `<tr><td>${esc(s.categorie)}</td><td class="num">${fmtInt.format(s.pieces)}</td>
        <td class="num">${fmtPct.format(s.partPremium)}</td><td class="num">${fmtPct.format(s.partMilieu)}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="note">Part des pièces dont le prix v0 atteint le seuil (comptage de scan). Si les seuils de l'Excel collaient au tri,
      le premium serait proche de 100 % au-dessus de ${fmtEur.format(seuilPremium)} et les autres catégories bien en dessous.</p>`;
  return `
    <h1>Hypothèses vs réel</h1>
    <p class="lead">Les hypothèses du business plan (Excel « Objectif test », premium corrigé) face à ce que la tonne a réellement donné.</p>
    <section class="card"><h2>Répartition : hypothèse, scan, vente <span class="muted">(toute la tonne)</span></h2>
      <div id="hyp-repartition">${repartitionParSource(g, etat.unite)}</div></section>
    ${carte('Hypothèses face au réel', table)}
    ${carte('Seuils de prix par catégorie', tableSeuils)}`;
}
