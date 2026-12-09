// Sélecteur Pièces / kg propre à chaque camembert : choix retenu par camembert, tant que l'unité globale ne change pas.
// Le HTML est produit par `ui.js` ; ce module garde les choix et branche les clics.

/** @typedef {import('./core.js').Unite} Unite */
/** @typedef {'pieces' | 'kg'} UniteCamembert */

/** Choix fait sur chaque camembert (clé : son titre), vidé dès que l'unité globale change. @type {Map<string, UniteCamembert>} */
const choix = new Map();
/** Unité globale sous laquelle les choix ont été faits. @type {Unite | null} */
let globaleDesChoix = null;

/** L'unité globale si le camembert la propose, sinon les pièces (€). @param {Unite} globale @returns {UniteCamembert} */
const parDefaut = (globale) => (globale === 'kg' ? 'kg' : 'pieces');

/**
 * Unité à afficher pour ce camembert : le dernier choix fait dessus, sauf si l'unité globale a changé depuis (tous les choix sont alors oubliés).
 * @param {string} cle @param {Unite} globale @returns {UniteCamembert}
 */
export function uniteCamembert(cle, globale) {
  if (globale !== globaleDesChoix) { choix.clear(); globaleDesChoix = globale; }
  return choix.get(cle) ?? parDefaut(globale);
}

/**
 * Branche une fois pour toutes les sélecteurs des camemberts affichés dans `root`.
 * Exception voulue au cycle `monter` / `signal` des pages : le sélecteur sert sur toutes les pages, sans état propre à l'une d'elles.
 * @param {HTMLElement} root
 */
export function brancherCamemberts(root) {
  root.addEventListener('click', (ev) => {
    const bouton = /** @type {HTMLElement} */ (ev.target).closest('[data-cam-unite]');
    const boite = bouton?.closest('[data-cam]');
    if (!(bouton instanceof HTMLElement) || !(boite instanceof HTMLElement)) return;
    const unite = /** @type {UniteCamembert} */ (bouton.dataset.camUnite);
    choix.set(/** @type {string} */ (boite.dataset.cam), unite);
    for (const b of boite.querySelectorAll('[data-cam-unite]')) b.setAttribute('aria-checked', String(b === bouton));
    for (const v of boite.querySelectorAll('[data-cam-variante]')) /** @type {HTMLElement} */ (v).hidden = /** @type {HTMLElement} */ (v).dataset.camVariante !== unite;
  });
}
