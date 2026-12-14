// Page « Fiabilité des prix » : confiance du prix v0, comparaison v0 / v2, gros écarts, avis sur v2.
import { fiabilitePrix } from './analyses.js';
import { esc, fmtInt, fmtPct, lienPiece } from './format.js';
import { barres, carte, fmtDec } from './ui.js';

/** @typedef {ReturnType<typeof import('./core.js').createGisement>} Gisement */
/** @typedef {import('./filtres-ui.js').Etat} Etat */

const fmtConf = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** @param {{valeur: string, pieces: number, confianceMoyenne: number}[]} rows @param {string} titre */
const tableConfiance = (rows, titre) => `
  <div class="defile"><table class="tableau">
    <thead><tr><th>${esc(titre)}</th><th class="num">Pièces</th><th class="num">Confiance moyenne</th></tr></thead>
    <tbody>${rows.map((r) => `<tr><td>${esc(r.valeur)}</td><td class="num">${fmtInt.format(r.pieces)}</td>
      <td class="num"><span class="conf" style="--c:${r.confianceMoyenne}">${fmtConf.format(r.confianceMoyenne)}</span></td></tr>`).join('')}</tbody>
  </table></div>`;

/** @param {Gisement} g @param {Etat} etat */
export function pagePrix(g, etat) {
  const ps = g.filtrer(etat.filtres);
  if (!ps.length) return '<h1>Fiabilité des prix</h1><p class="info">Aucune pièce ne correspond aux filtres.</p>';
  const f = fiabilitePrix(ps);
  const c = f.comparaison;
  const tranches = barres(f.tranches.map((t) => ({ libelle: t.libelle, valeur: t.pieces, texte: `${fmtInt.format(t.pieces)} <span class="muted">${fmtPct.format(t.part)}</span>` })))
    + `<p class="note">Confiance moyenne : ${f.confianceMoyenne == null ? '–' : fmtConf.format(f.confianceMoyenne)}.
       ${f.sansConfiance ? `${fmtInt.format(f.sansConfiance)} pièce(s) sans confiance, comptée(s) à part.` : ''}</p>`;
  const ecarts = `
    <div class="defile"><table class="tableau">
      <thead><tr><th>Confiance v0</th><th class="num">Pièces</th><th class="num">Écart moyen |v2 − v0|</th><th class="num">Gros écarts</th></tr></thead>
      <tbody>${f.ecartParConfiance.map((r) => `<tr><td>${esc(r.libelle)}</td><td class="num">${fmtInt.format(r.pieces)}</td>
        <td class="num">${r.ecartMoyen == null ? '–' : `${fmtDec.format(r.ecartMoyen)} €`}</td><td class="num">${fmtPct.format(r.partGrosEcarts)}</td></tr>`).join('')}</tbody>
    </table></div>`;
  const gros = `
    <div class="defile table-haute"><table class="tableau">
      <thead><tr><th>Référence</th><th>Catégorie</th><th>Type</th><th>Marque</th><th class="num">v0</th><th class="num">v2</th><th class="num">Confiance</th></tr></thead>
      <tbody>${f.grosEcarts.slice(0, 200).map((p) => `<tr><td>${lienPiece(p.ref)}</td><td>${esc(p.categorie)}</td><td>${esc(p.article)}</td><td>${esc(p.marque)}</td>
        <td class="num">${fmtDec.format(/** @type {number} */ (p.prixV0))} €</td><td class="num">${fmtDec.format(/** @type {number} */ (p.prixV2))} €</td>
        <td class="num">${p.confiance == null ? '–' : fmtConf.format(p.confiance)}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="note">${fmtInt.format(f.grosEcarts.length)} pièces : v2 au moins double ou au plus moitié de v0, avec au moins 10 € d'écart. Triées par écart décroissant${f.grosEcarts.length > 200 ? ', 200 premières affichées' : ''}. La référence ouvre la fiche de la pièce, ↗ sa fiche Trosort.</p>`;
  return `
    <h1>Fiabilité des prix</h1>
    <p class="lead">Jusqu'où se fier au prix v0 du moteur Trosort, et que vaut l'estimation v2.</p>
    ${carte('Confiance du prix v0', tranches, '(pièces par tranche de 0,1)')}
    <div class="ca-grille">
      ${carte('Confiance selon le prix v0', tableConfiance(f.parPrix, 'Tranche de prix'))}
      ${carte('Confiance selon la catégorie', tableConfiance(f.parCategorie, 'Catégorie'))}
      ${carte('Confiance selon le genre', tableConfiance(f.parGenre, 'Genre'))}
      ${carte('Confiance selon la marque', tableConfiance(f.parMarque.slice(0, 15), 'Marque'), '(au moins 10 pièces)')}
    </div>
    ${carte('Confiance selon le type', tableConfiance(f.parType.slice(0, 20), 'Type'), '(au moins 10 pièces)')}
    <div class="ca-grille">
      ${carte('Prix v0 et v2', nuage(f.nuage), `(${fmtInt.format(c.paires)} pièces avec les deux prix)`)}
      ${carte('Rapport v2 / v0', barres(f.repartitionRapport.map((r) => ({ libelle: r.libelle, valeur: r.pieces, texte: fmtInt.format(r.pieces) }))))}
    </div>
    ${carte('Écart v0 / v2 selon la confiance', ecarts)}
    ${carte('Gros écarts à vérifier', gros)}
    ${carte('Avis sur le prix v2', avis(f))}`;
}

/** Nuage de points v0 / v2 (SVG), axes bornés au 98e centile pour rester lisible. @param {{v0: number, v2: number}[]} pts */
function nuage(pts) {
  if (!pts.length) return '<p class="muted">Aucune pièce avec les deux prix.</p>';
  const tri = (/** @type {number[]} */ v) => [...v].sort((a, b) => a - b)[Math.floor(v.length * 0.98)] || 1;
  const max = Math.ceil(Math.max(tri(pts.map((p) => p.v0)), tri(pts.map((p) => p.v2))) / 10) * 10;
  const W = 360, H = 300, m = 34;
  const x = (/** @type {number} */ v) => m + (Math.min(v, max) / max) * (W - m - 8);
  const y = (/** @type {number} */ v) => H - m - (Math.min(v, max) / max) * (H - m - 8);
  const graduations = [0, max / 2, max];
  return `<svg class="nuage" viewBox="0 0 ${W} ${H}" role="img" aria-label="Nuage de points prix v0 et v2">
    <line x1="${x(0)}" y1="${y(0)}" x2="${x(max)}" y2="${y(max)}" class="diag"/>
    ${pts.map((p) => `<circle cx="${x(p.v0).toFixed(1)}" cy="${y(p.v2).toFixed(1)}" r="2"/>`).join('')}
    ${graduations.map((v) => `<text x="${x(v)}" y="${H - m + 16}" text-anchor="middle">${v} €</text><text x="${m - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    <text x="${W / 2}" y="${H - 2}" text-anchor="middle" class="axe">prix v0</text>
    <text x="10" y="${H / 2}" transform="rotate(-90 10 ${H / 2})" text-anchor="middle" class="axe">prix v2</text>
  </svg><p class="note">Diagonale : v2 = v0. Les points au-delà de ${max} € sont ramenés au bord.</p>`;
}

/** Avis critique sur v2, rédigé à partir des résultats de la sélection. @param {ReturnType<typeof fiabilitePrix>} f */
function avis(f) {
  const c = f.comparaison;
  if (!c.paires || c.moyenneV0 == null || c.moyenneV2 == null || c.rapportMedian == null) return '<p class="muted">Pas assez de pièces avec les deux prix.</p>';
  const partGros = f.grosEcarts.length / c.paires;
  const faible = f.ecartParConfiance.filter((r) => r.tranche < 5);
  const forte = f.ecartParConfiance.filter((r) => r.tranche >= 8);
  /** @param {typeof faible} rows */
  const moyGros = (rows) => { const n = rows.reduce((s, r) => s + r.pieces, 0); return n ? rows.reduce((s, r) => s + r.partGrosEcarts * r.pieces, 0) / n : null; };
  const gf = moyGros(faible), gF = moyGros(forte);
  return `
    <div class="avis">
      <p><b>v2 est nettement plus optimiste que v0.</b> Sur ${fmtInt.format(c.paires)} pièces, v2 vaut en moyenne ${fmtDec.format(c.moyenneV2)} € contre
        ${fmtDec.format(c.moyenneV0)} € pour v0 ; le rapport médian v2 / v0 est de ${fmtDec.format(c.rapportMedian)} et v2 dépasse v0 pour
        ${fmtPct.format(c.partV2Superieur)} des pièces.</p>
      <p><b>Les deux estimations se ressemblent peu.</b> Leur corrélation n'est que de ${c.correlation == null ? '–' : fmtDec.format(c.correlation)}
        et ${fmtPct.format(partGros)} des pièces présentent un gros écart (du simple au double, et au moins 10 €).
        ${gf != null && gF != null ? `Les gros écarts touchent ${fmtPct.format(gf)} des pièces à confiance v0 faible (moins de 0,5) contre ${fmtPct.format(gF)} à confiance forte (0,8 et plus) : ${gf > gF ? 'la confiance v0 aide à repérer les prix fragiles' : 'la confiance v0 ne suffit pas à repérer les prix fragiles'}.` : ''}</p>
      <p><b>Recommandation.</b> Garder v0 comme prix de référence pour valoriser la tonne : il est plus prudent et accompagné d'une confiance.
        Utiliser v2 comme signal à vérifier, pas comme prix : une pièce où v2 dépasse largement v0 mérite un contrôle humain avant publication,
        en commençant par la liste des gros écarts ci-dessus. Ne pas bâtir le business plan sur v2 tant que des ventes réelles ne l'ont pas confirmé.</p>
      <p class="note">Avis calculé sur la sélection filtrée ; il change avec les filtres.</p>
    </div>`;
}
