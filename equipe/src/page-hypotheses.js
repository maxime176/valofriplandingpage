// Page « Hypothèses vs réel » : chaque hypothèse de l'Excel face au réel de toute la tonne.
import { hypothesesVsReel } from './analyses.js';
import { esc, fmtEur, fmtInt, fmtKg, fmtPct } from './format.js';
import { carte } from './ui.js';

/** @typedef {ReturnType<typeof import('./core.js').createGisement>} Gisement */
/** @typedef {import('./analyses.js').LigneHypothese} LigneHypothese */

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

/** @param {Gisement} g */
export function pageHypotheses(g) {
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
    ${carte('Hypothèses face au réel', table)}
    ${carte('Seuils de prix par catégorie', tableSeuils)}`;
}
