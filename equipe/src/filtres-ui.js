// Barre de filtres globale : un seul état de filtres, partagé par toutes les pages.
import { DIMENSIONS, UNITES, filtreActif } from './core.js';
import { esc, fmtInt } from './format.js';

/** @typedef {import('./core.js').Filtres} Filtres */
/** @typedef {import('./core.js').CleFiltre} CleFiltre */
/** @typedef {import('./core.js').Dimension} Dimension */
/** @typedef {ReturnType<typeof import('./core.js').createGisement>} Gisement */
/** @typedef {{filtres: Filtres, unite: import('./core.js').Unite}} Etat */

/**
 * Monte la barre de filtres dans `root`. Appelle `onChange` à chaque modification de l'état.
 * @param {HTMLElement} root
 * @param {Gisement} g
 * @param {Etat} etat (modifié en place)
 * @param {() => void} onChange
 * Chaque valeur d'un menu affiche son nombre de pièces parmi celles retenues par les autres filtres.
 * @returns {{rafraichirComptes: () => void}} remet à jour ces nombres (après une saisie)
 */
export function mountFilterBar(root, g, etat, onChange) {
  const [categorie, ...prioritaires] = DIMENSIONS.filter((d) => d.prioritaire);
  const autres = DIMENSIONS.filter((d) => !d.prioritaire);

  root.innerHTML = `
    <div class="fb-row">
      ${chips(categorie)}
      <div class="fb-units" role="radiogroup" aria-label="Unité">
        ${UNITES.map((u) => `<button type="button" role="radio" data-unite="${u.id}">${esc(u.libelle)}</button>`).join('')}
      </div>
    </div>
    <div class="fb-row">
      ${prioritaires.map(controle).join('')}
      <button type="button" class="fb-more" aria-expanded="false" aria-controls="fb-more-panel">Plus de filtres<span class="fb-more-count"></span></button>
    </div>
    <div id="fb-more-panel" class="fb-more-panel" hidden>${autres.map(controle).join('')}</div>
    <div class="fb-active" aria-live="polite"></div>`;

  /** Boutons bascule, pour un filtre à peu de valeurs. @param {Dimension} d */
  function chips(d) {
    return `<div class="fb-chips" data-cle="${d.cle}" role="group" aria-label="${esc(d.libelle)}">
      ${g.options(d.cle).map((o) => `<button type="button" class="chip" data-valeur="${esc(o.valeur)}" aria-pressed="false">${esc(o.libelle)}</button>`).join('')}
    </div>`;
  }

  /** @param {Dimension} d */
  function controle(d) {
    if (d.sorte === 'plage' || d.sorte === 'dates') {
      const [min, max] = g.bornes(d.cle).map((b) => (b == null ? '' : esc(b)));
      const type = d.sorte === 'dates' ? 'date' : 'number';
      const attrs = `type="${type}" ${d.pas ? `step="${d.pas}" inputmode="decimal"` : ''} min="${min}" max="${max}"`;
      return `<fieldset class="fb-range" data-cle="${d.cle}">
        <legend>${esc(d.libelle)}${d.unite ? ` (${esc(d.unite)})` : ''}</legend>
        <input ${attrs} data-borne="0" placeholder="${min}" aria-label="${esc(d.libelle)} minimum">
        <span aria-hidden="true">–</span>
        <input ${attrs} data-borne="1" placeholder="${max}" aria-label="${esc(d.libelle)} maximum">
      </fieldset>`;
    }
    const options = g.options(d.cle);
    return `<details class="ms" data-cle="${d.cle}">
      <summary><span class="ms-label">${esc(d.libelle)}</span><span class="ms-count"></span></summary>
      <div class="ms-panel">
        ${options.length > 8 ? `<input type="search" class="ms-search" placeholder="Rechercher…" aria-label="Rechercher dans ${esc(d.libelle)}">` : ''}
        <ul class="ms-list">
          ${options.map((o) => `<li><label><input type="checkbox" value="${esc(o.valeur)}"><span class="ms-opt">${esc(o.libelle)}</span><span class="ms-n" data-valeur="${esc(o.valeur)}">${fmtInt.format(o.pieces)}</span></label></li>`).join('')}
        </ul>
      </div>
    </details>`;
  }

  // --- Interactions -------------------------------------------------------------------------

  /** Toute modification de l'état passe par ici. */
  function notifier() {
    synchroniser();
    onChange();
  }

  /** @param {CleFiltre} cle @param {any[]} valeur */
  function poser(cle, valeur) {
    const filtres = /** @type {Record<string, any>} */ (etat.filtres);
    if (filtreActif(valeur)) filtres[cle] = valeur;
    else delete filtres[cle];
    notifier();
  }

  root.addEventListener('click', (ev) => {
    const cible = /** @type {HTMLElement} */ (ev.target);
    const chip = cible.closest('.fb-chips .chip');
    if (chip instanceof HTMLElement) {
      const cle = /** @type {CleFiltre} */ (/** @type {HTMLElement} */ (chip.parentElement).dataset.cle);
      const v = /** @type {string} */ (chip.dataset.valeur);
      const sel = new Set(/** @type {string[]} */ (etat.filtres[cle] ?? []));
      sel.has(v) ? sel.delete(v) : sel.add(v);
      poser(cle, [...sel]);
      return;
    }
    const unite = cible.closest('[data-unite]');
    if (unite instanceof HTMLElement) {
      etat.unite = /** @type {Etat['unite']} */ (unite.dataset.unite);
      notifier();
      return;
    }
    if (cible.closest('.fb-more')) {
      const panel = /** @type {HTMLElement} */ (root.querySelector('.fb-more-panel'));
      panel.hidden = !panel.hidden;
      root.querySelector('.fb-more')?.setAttribute('aria-expanded', String(!panel.hidden));
      return;
    }
    const retirer = cible.closest('[data-pastille]');
    if (retirer instanceof HTMLElement) {
      const pastille = g.pastilles(etat.filtres)[Number(retirer.dataset.pastille)];
      if (pastille) etat.filtres = g.retirer(etat.filtres, pastille);
      notifier();
      return;
    }
    if (cible.closest('.fb-reset')) {
      etat.filtres = {};
      notifier();
    }
  });

  root.addEventListener('change', (ev) => {
    const cible = /** @type {HTMLInputElement} */ (ev.target);
    const ms = cible.closest('.ms');
    if (ms instanceof HTMLElement && cible.type === 'checkbox') {
      const coches = [...ms.querySelectorAll('input[type=checkbox]:checked')].map((i) => /** @type {HTMLInputElement} */ (i).value);
      poser(/** @type {CleFiltre} */ (ms.dataset.cle), coches);
      return;
    }
    const plage = cible.closest('.fb-range');
    if (plage instanceof HTMLElement) {
      const conv = (/** @type {HTMLInputElement} */ i) => (i.value === '' ? null : i.type === 'number' ? Number(i.value) : i.value);
      poser(/** @type {CleFiltre} */ (plage.dataset.cle), [...plage.querySelectorAll('input')].map(conv));
    }
  });

  root.addEventListener('input', (ev) => {
    const cible = /** @type {HTMLInputElement} */ (ev.target);
    if (!cible.classList.contains('ms-search')) return;
    const q = cible.value.trim().toLocaleLowerCase('fr');
    for (const li of /** @type {NodeListOf<HTMLElement>} */ (cible.closest('.ms')?.querySelectorAll('li') ?? [])) {
      li.hidden = !!q && !(li.textContent ?? '').toLocaleLowerCase('fr').includes(q);
    }
  });

  // Un seul menu ouvert à la fois ; un clic ailleurs les ferme.
  root.addEventListener('toggle', (ev) => {
    const d = /** @type {HTMLDetailsElement} */ (ev.target);
    if (d.open) for (const autre of root.querySelectorAll('details.ms[open]')) if (autre !== d) /** @type {HTMLDetailsElement} */ (autre).open = false;
  }, true);
  document.addEventListener('click', (ev) => {
    if (!(/** @type {HTMLElement} */ (ev.target)).closest('details.ms')) {
      for (const d of root.querySelectorAll('details.ms[open]')) /** @type {HTMLDetailsElement} */ (d).open = false;
    }
  });

  /**
   * Nombre de pièces de chaque valeur d'un menu, parmi les pièces retenues par les autres filtres : le filtre du
   * menu lui-même n'est pas appliqué, pour que ses autres valeurs gardent leur nombre et restent utiles à cocher.
   * @param {CleFiltre} cle
   */
  function comptesParValeur(cle) {
    const dim = /** @type {Dimension} */ (DIMENSIONS.find((d) => d.cle === cle));
    const { [cle]: _sansCeFiltre, ...autres } = /** @type {Record<string, any>} */ (etat.filtres);
    /** @type {Map<string, number>} */
    const n = new Map();
    for (const p of g.filtrer(autres)) {
      const v = dim.valeurs(p);
      for (const x of Array.isArray(v) ? v : [v]) if (x != null) n.set(String(x), (n.get(String(x)) ?? 0) + 1);
    }
    return n;
  }

  /** Nombre de pièces de chaque valeur des menus. */
  function compter() {
    for (const ms of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('.ms'))) {
      const n = comptesParValeur(/** @type {CleFiltre} */ (ms.dataset.cle));
      for (const span of /** @type {NodeListOf<HTMLElement>} */ (ms.querySelectorAll('.ms-n'))) {
        const nb = n.get(/** @type {string} */ (span.dataset.valeur)) ?? 0;
        span.textContent = fmtInt.format(nb);
        /** @type {HTMLElement} */ (span.closest('li')).classList.toggle('ms-vide', nb === 0);
      }
    }
  }

  /** Remet les contrôles, les nombres, le compteur et les pastilles en accord avec l'état. */
  function synchroniser() {
    const f = etat.filtres;
    compter();
    for (const groupe of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('.fb-chips'))) {
      const sel = /** @type {string[]} */ (f[/** @type {CleFiltre} */ (groupe.dataset.cle)] ?? []);
      for (const chip of /** @type {NodeListOf<HTMLElement>} */ (groupe.querySelectorAll('.chip'))) {
        chip.setAttribute('aria-pressed', String(sel.includes(/** @type {string} */ (chip.dataset.valeur))));
      }
    }
    for (const ms of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('.ms'))) {
      const sel = new Set(/** @type {string[]} */ (f[/** @type {CleFiltre} */ (ms.dataset.cle)] ?? []));
      for (const i of /** @type {NodeListOf<HTMLInputElement>} */ (ms.querySelectorAll('input[type=checkbox]'))) i.checked = sel.has(i.value);
      /** @type {HTMLElement} */ (ms.querySelector('.ms-count')).textContent = sel.size ? String(sel.size) : '';
      ms.classList.toggle('is-active', sel.size > 0);
    }
    for (const r of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('.fb-range'))) {
      const v = /** @type {any[] | undefined} */ (f[/** @type {CleFiltre} */ (r.dataset.cle)]);
      r.querySelectorAll('input').forEach((i, k) => { i.value = v?.[k] == null ? '' : String(v[k]); });
      r.classList.toggle('is-active', filtreActif(v));
    }
    for (const b of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll('[data-unite]'))) {
      b.setAttribute('aria-checked', String(b.dataset.unite === etat.unite));
    }
    const nbAutres = autres.filter((d) => filtreActif(f[d.cle])).length;
    /** @type {HTMLElement} */ (root.querySelector('.fb-more-count')).textContent = nbAutres ? ` (${nbAutres})` : '';

    const pastilles = g.pastilles(f);
    const total = g.resume(f).pieces;
    /** @type {HTMLElement} */ (root.querySelector('.fb-active')).innerHTML = pastilles.length
      ? `<span class="fb-total">${fmtInt.format(total)} pièces sélectionnées</span>
         ${pastilles.map((p, i) => `<span class="pill">${esc(p.libelle)}<button type="button" data-pastille="${i}" aria-label="Retirer ${esc(p.libelle)}">×</button></span>`).join('')}
         <button type="button" class="fb-reset">Tout réinitialiser</button>`
      : `<span class="fb-total">Toute la tonne · ${fmtInt.format(total)} pièces</span>`;
  }

  synchroniser();

  return {
    rafraichirComptes: synchroniser,
  };
}
