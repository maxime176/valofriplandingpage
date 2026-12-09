// Page « La tonne » : indicateurs clés, entonnoir de la tonne réelle, répartition par catégorie, poids moyens.
import { enUnite, UNITES } from './core.js';
import { NON_CLASSE } from './referentiel.js';
import { esc, fmtEcart, fmtEur, fmtGrammes, fmtInt, fmtKg, fmtPct, fmtPrixCentimes, texteEnUnite } from './format.js';
import { avecCamembert } from './ui.js';

/** @typedef {ReturnType<typeof import('./core.js').createGisement>} Gisement */
/** @typedef {import('./filtres-ui.js').Etat} Etat */

/** @param {Gisement} g @param {Etat} etat */
export function pageTonne(g, etat) {
  return `
    <h1>La tonne</h1>
    <p class="lead">Ce que contient la tonne de gisement collectée, triée et scannée.</p>
    ${indicateurs(g, etat)}
    ${entonnoir(g)}
    ${repartition(g, etat)}
    ${poidsMoyens(g)}`;
}

/** @param {Gisement} g @param {Etat} etat */
function indicateurs(g, etat) {
  const k = g.indicateurs(etat.filtres);
  const poids = k.kgPese ? 'Poids <span class="estime">pesé</span>' : 'Poids <span class="estime">≈ estimé</span>';
  /** @param {string} labelHtml libellé (HTML de confiance) @param {string} valeur @param {string} [titre] */
  const kpi = (labelHtml, valeur, titre = '') =>
    `<div class="kpi"${titre ? ` title="${esc(titre)}"` : ''}><div class="kpi-label">${labelHtml}</div><div class="kpi-value">${esc(valeur)}</div></div>`;
  return `
    <section class="kpis kpis-6" aria-label="Indicateurs clés de la sélection">
      ${kpi('Pièces scannées', fmtInt.format(k.pieces))}
      ${kpi(poids, `${k.kgPese ? '' : '≈ '}${fmtKg.format(k.kg)} kg`)}
      ${kpi('Valeur v0', fmtEur.format(k.valeurV0))}
      ${kpi('Prix moyen', fmtPrixCentimes(k.prixMoyen), 'Moyenne des prix v0 (pièces sans prix exclues)')}
      ${kpi('Prix médian', fmtPrixCentimes(k.prixMedian), 'Médiane des prix v0 (pièces sans prix exclues)')}
      ${kpi('Marques connues', k.partMarquesConnues == null ? '–' : fmtPct.format(k.partMarquesConnues), 'Part des pièces dont la marque a été reconnue')}
    </section>`;
}

/** @param {Gisement} g */
function entonnoir(g) {
  const e = g.entonnoir();
  /**
   * @param {string} libelle @param {number} kg @param {'total' | 'retrait' | 'palier' | 'final'} sorte
   * @param {string} [detail] texte complémentaire (déjà échappé)
   */
  const etape = (libelle, kg, sorte, detail = '') => `
    <li class="etape ${sorte}">
      <div class="etape-tete"><span class="etape-libelle">${esc(libelle)}</span>
        <span class="etape-kg">${sorte === 'retrait' ? '− ' : ''}${fmtKg.format(kg)} kg <span class="muted">${fmtPct.format(kg / e.total)}</span></span></div>
      <span class="etape-barre"><span style="width:${(kg / e.total) * 100}%"></span></span>
      ${detail ? `<p class="etape-detail">${detail}</p>` : ''}
    </li>`;
  const detailEcreme = e.ecremeAvantMachine.detail.map((d) => `${esc(d.libelle)} ${fmtKg.format(d.kg)} kg`).join(' · ');
  const detailMachine = `Crème ${fmtKg.format(e.creme)} kg (dont ${fmtKg.format(e.misDeCote)} kg de chaussures et sacs) · écrémé machine ${fmtKg.format(e.ecremeMachine)} kg`;
  return `
    <section class="card">
      <h2>Entonnoir de la tonne <span class="muted">(pesées réelles, toute la tonne)</span></h2>
      <ol class="entonnoir">
        ${etape('Tonne collectée', e.total, 'total')}
        ${etape('Écrémé avant machine', e.ecremeAvantMachine.kg, 'retrait', detailEcreme)}
        ${etape('Passé en machine', e.entreeMachine, 'palier', detailMachine)}
        ${etape('Chaussures et sacs mis de côté', e.misDeCote, 'retrait')}
        ${etape('Scanné', e.scanne, 'final')}
      </ol>
      <p class="note">Pesées avec la tare des chariots déduite. Elles portent sur toute la tonne : les filtres ne s'y appliquent pas.</p>
    </section>`;
}

/** @param {Gisement} g @param {Etat} etat */
function repartition(g, etat) {
  const cats = g.parCategorie(etat.filtres);
  const total = cats.reduce((s, c) => s + enUnite(c, etat.unite), 0) || 1;
  const unite = UNITES.find((u) => u.id === etat.unite)?.libelle.toLowerCase() ?? '';
  /** @param {string} id */
  const sel = (id) => (id === etat.unite ? ' class="num sel"' : ' class="num"');
  /** @param {typeof cats[number]} c */
  const ligne = (c) => {
    const part = enUnite(c, etat.unite) / total;
    const vide = c.pieces === 0;
    return `<tr${vide ? ' class="vide"' : ''}><th scope="row">${esc(c.categorie)}</th>
      <td class="bar-cell"><span class="bar" style="width:${part * 100}%"></span></td>
      <td${sel('kg')}>${vide ? '–' : texteEnUnite(c, 'kg')}</td><td${sel('pieces')}>${fmtInt.format(c.pieces)}</td>
      <td${sel('eur')}>${fmtEur.format(c.valeurV0)}</td><td class="num muted">${fmtPct.format(part)}</td></tr>`;
  };
  const nc = cats.find((c) => c.categorie === NON_CLASSE && c.pieces > 0);
  return `
    <section class="card">
      <h2>Répartition par catégorie <span class="muted">(part en ${esc(unite)})</span></h2>
      ${avecCamembert(`<div class="defile"><table class="bars repartition">
        <thead><tr><th></th><th></th><th${sel('kg')}>kg</th><th${sel('pieces')}>Pièces</th><th${sel('eur')}>Valeur v0</th><th class="num">Part</th></tr></thead>
        <tbody>${cats.filter((c) => c.categorie !== NON_CLASSE).map(ligne).join('')}</tbody>
        ${nc ? `<tbody class="a-part">${ligne(nc)}</tbody>` : ''}
      </table></div>`, {
        pieces: cats.map((c) => ({ libelle: c.categorie, valeur: c.pieces })),
        kg: cats.map((c) => ({ libelle: c.categorie, valeur: c.kg, estime: !c.kgPese })),
      }, etat.unite, 'Répartition par catégorie')}
      <p class="note">Non classé : pièces dont la catégorie corrigée ne correspond à aucune catégorie Valofrip.
        ≈ : poids estimé au poids moyen de la catégorie (non classé : poids moyen de tout le scanné).</p>
    </section>`;
}

/** @param {Gisement} g */
function poidsMoyens(g) {
  const pm = g.poidsMoyens();
  return `
    <section class="card">
      <h2>Poids moyen d'une pièce scannée <span class="muted">(toute la tonne, hypothèse ${fmtGrammes(pm.hypothese)})</span></h2>
      <div class="defile"><table class="tableau">
        <thead><tr><th>Catégorie</th><th class="num">Pesée</th><th class="num">Pièces scannées</th><th class="num">Poids moyen</th><th class="num">Écart à l'hypothèse</th></tr></thead>
        <tbody>${pm.lignes.map((c) => `<tr${c.kgPese == null ? ' class="a-part"' : ''}>
          <td>${esc(c.categorie)}</td>
          <td class="num">${c.kgPese == null ? '<span class="muted">pas de pesée</span>' : `${fmtKg.format(c.kgPese)} kg`}</td>
          <td class="num">${fmtInt.format(c.pieces)}</td>
          <td class="num">${c.kgPese == null ? '≈ ' : ''}${fmtGrammes(c.poidsMoyen)}</td>
          <td class="num">${fmtEcart.format(c.ecart)}</td></tr>`).join('')}</tbody>
      </table></div>
      <p class="note">Poids moyen = pesée de la catégorie ÷ pièces scannées (les ${fmtKg.format(pm.misDeCote)} kg de chaussures et sacs non scannés
        sont exclus). Non classé : poids moyen de tout le scanné (${fmtKg.format(pm.kgScanne)} kg ÷ ${fmtInt.format(pm.piecesScannees)} pièces).
        Les kg d'une sélection filtrée sont estimés avec le poids moyen de la catégorie de chaque pièce.</p>
    </section>`;
}
