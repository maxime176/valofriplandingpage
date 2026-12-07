// Page « Valeur de la tonne » : simulateur de chiffre d'affaires à curseurs.
import { parametresParDefaut, simulerValeur } from './analyses.js';
import { esc, fmtEur, fmtKg, fmtPct } from './format.js';

/** @typedef {ReturnType<typeof import('./core.js').createGisement>} Gisement */
/** @typedef {import('./filtres-ui.js').Etat} Etat */
/** @typedef {import('./analyses.js').ParamsValeur} ParamsValeur */

/** Paramètres choisis, gardés le temps de la session (null = valeurs de l'Excel). @type {ParamsValeur | null} */
let params = null;

const CURSEURS = /** @type {const} */ ([
  { cle: 'tauxVente', libelle: 'Taux de vente du premium en ligne (4 semaines)', min: 0, max: 1, pas: 0.05, pct: true },
  { cle: 'pctPrix', libelle: 'Prix réellement obtenu, en % du prix v0', min: 0.3, max: 1.5, pas: 0.05, pct: true },
  { cle: 'prixKiloMilieu', libelle: 'Milieu de gamme vendu en gros (€/kg)', min: 0, max: 30, pas: 0.5, pct: false },
  { cle: 'prixKiloBas', libelle: 'Bas de gamme vendu en gros (€/kg)', min: 0, max: 20, pas: 0.5, pct: false },
]);

/** @param {number} v @param {boolean} pct */
const fmtCurseur = (v, pct) => (pct ? fmtPct.format(v) : `${fmtKg.format(v)} €/kg`);

/** @param {Gisement} g @param {Etat} etat */
export function pageValeur(g, etat) {
  const p = params ?? parametresParDefaut(g);
  return `
    <h1>Valeur de la tonne</h1>
    <p class="lead">Chiffre d'affaires de la tonne selon les hypothèses de départ et selon les prix scannés. La partie « prix scannés » suit les filtres.</p>
    <section class="card simu">
      <div class="curseurs">
        ${CURSEURS.map((c) => `<label class="curseur"><span>${esc(c.libelle)} <b data-val="${c.cle}">${fmtCurseur(p[c.cle], c.pct)}</b></span>
          <input type="range" data-cle="${c.cle}" min="${c.min}" max="${c.max}" step="${c.pas}" value="${p[c.cle]}"></label>`).join('')}
        <label class="curseur"><span>Objectif de chiffre d'affaires (€)</span>
          <input type="number" data-cle="objectif" min="0" step="100" placeholder="ex. 5000" value="${p.objectif ?? ''}"></label>
        <button type="button" class="bouton bouton-inline" id="vt-reset">Revenir aux valeurs de l'Excel</button>
      </div>
    </section>
    <div id="vt-resultat">${resultat(g, etat, p)}</div>`;
}

/** @param {HTMLElement} root @param {Gisement} g @param {AbortSignal} signal @param {Etat} etat */
export function monterValeur(root, g, signal, etat) {
  const maj = () => {
    const p = params ?? parametresParDefaut(g);
    for (const c of CURSEURS) {
      const el = root.querySelector(`[data-val="${c.cle}"]`);
      if (el) el.textContent = fmtCurseur(p[c.cle], c.pct);
    }
    /** @type {HTMLElement} */ (root.querySelector('#vt-resultat')).innerHTML = resultat(g, etat, p);
  };
  root.addEventListener('input', (ev) => {
    const el = /** @type {HTMLInputElement} */ (ev.target);
    const cle = el.dataset.cle;
    if (!cle) return;
    const p = { ...(params ?? parametresParDefaut(g)) };
    if (cle === 'objectif') p.objectif = el.value === '' ? null : Math.max(0, Number(el.value));
    else /** @type {any} */ (p)[cle] = Number(el.value);
    params = p;
    maj();
  }, { signal });
  root.querySelector('#vt-reset')?.addEventListener('click', () => {
    params = null;
    const p = parametresParDefaut(g);
    for (const el of root.querySelectorAll('input[data-cle]')) {
      const input = /** @type {HTMLInputElement} */ (el);
      const v = /** @type {any} */ (p)[/** @type {string} */ (input.dataset.cle)];
      input.value = v == null ? '' : String(v);
    }
    maj();
  }, { signal });
}

/** @param {Gisement} g @param {Etat} etat @param {ParamsValeur} p */
function resultat(g, etat, p) {
  const r = simulerValeur(g, etat.filtres, p);
  const h = g.referentiel.hypotheses;
  /** @param {string} titre @param {typeof r.hypothese} ca @param {string[]} details */
  const colonne = (titre, ca, details) => `
    <section class="card ca">
      <h2>${esc(titre)}</h2>
      <div class="ca-total">${fmtEur.format(ca.total)}</div>
      <table class="tableau"><tbody>
        <tr><td>Premium vendu en ligne</td><td class="num">${fmtEur.format(ca.premium)}</td></tr>
        <tr><td>Milieu de gamme en gros</td><td class="num">${fmtEur.format(ca.milieu)}</td></tr>
        <tr><td>Bas de gamme en gros</td><td class="num">${fmtEur.format(ca.bas)}</td></tr>
      </tbody></table>
      <p class="note">${details.join('<br>')}</p>
    </section>`;
  const t = r.tauxNecessaire;
  return `
    <div class="ca-grille">
      ${colonne('Selon les hypothèses de départ', r.hypothese, [
        `${h.premiumCorrige.pieces} pièces premium × taux de vente × ${fmtEur.format(h.prixMoyenEnLigne)} de prix moyen en ligne`,
        'Milieu et bas de gamme : kg de l’Excel × prix au kilo'])}
      ${colonne('Selon les prix scannés', r.scanne, [
        `Prix v0 du premium : ${fmtEur.format(r.v0Premium)} × taux de vente × % du prix obtenu`,
        `Milieu de gamme ≈ ${fmtKg.format(r.kgMilieu)} kg, bas de gamme ≈ ${fmtKg.format(r.kgBas)} kg (sélection filtrée)`])}
    </div>
    <section class="card">
      <h2>Taux de vente nécessaire</h2>
      ${t == null ? '<p class="muted">Saisissez un objectif de chiffre d’affaires pour connaître le taux de vente du premium nécessaire.</p>'
        : t.atteignable
          ? `<p class="ca-taux">${fmtPct.format(t.taux)}</p><p class="note">du premium à vendre en ligne, au prix obtenu choisi, pour atteindre ${fmtEur.format(/** @type {number} */ (p.objectif))}
             (milieu et bas de gamme vendus en gros compris).</p>`
          : `<p class="ca-taux inatteignable">Inatteignable</p><p class="note">Même en vendant 100 % du premium, l’objectif de ${fmtEur.format(/** @type {number} */ (p.objectif))} n’est pas atteint avec cette sélection et ces prix.</p>`}
    </section>`;
}
