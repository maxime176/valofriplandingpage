// Visionneuse de photos : un clic sur une photo l'ouvre par-dessus la page, sans la quitter.
// Zoom à la molette, aux boutons + / − ou au double-clic ; glisser déplace la photo agrandie.
// Échap, le bouton Fermer ou un clic hors de la photo ramènent à la page. Ctrl / Cmd + clic ouvre toujours un onglet.

const ZOOM_MIN = 1;
const ZOOM_MAX = 8;
const PAS = 1.5;
const fmtZoom = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

/**
 * Branche la visionneuse sur `zone` : tout lien `a[data-visionneuse]` (valeur : la référence) vers une photo l'ouvre.
 * @param {HTMLElement} zone
 */
export function brancherVisionneuse(zone) {
  const dlg = document.createElement('dialog');
  dlg.className = 'visionneuse';
  dlg.setAttribute('aria-labelledby', 'vn-titre');
  dlg.innerHTML = `
    <div class="vn-barre">
      <h2 id="vn-titre"></h2>
      <div class="vn-actions">
        <button type="button" data-vn="moins" aria-label="Dézoomer">−</button>
        <span class="vn-zoom" role="status"></span>
        <button type="button" data-vn="plus" aria-label="Zoomer">+</button>
        <button type="button" data-vn="ajuster">Taille ajustée</button>
        <a class="vn-onglet" target="_blank" rel="noopener">Ouvrir dans un onglet</a>
        <button type="button" data-vn="fermer" class="vn-fermer" aria-label="Fermer">×</button>
      </div>
    </div>
    <div class="vn-cadre"><img alt="" draggable="false"></div>`;
  document.body.append(dlg);
  const cadre = /** @type {HTMLElement} */ (dlg.querySelector('.vn-cadre'));
  const img = /** @type {HTMLImageElement} */ (dlg.querySelector('img'));
  const zoomAffiche = /** @type {HTMLElement} */ (dlg.querySelector('.vn-zoom'));

  // Zoom `s` et décalage (x, y) en pixels, depuis le centre du cadre.
  let s = 1, x = 0, y = 0;
  /** Glissement en cours ; `deplace` : le dernier appui a déplacé la photo (ce n'était pas un clic). */
  let depart = /** @type {{px: number, py: number, x: number, y: number} | null} */ (null);
  let deplace = false;
  function appliquer() {
    if (s <= ZOOM_MIN) { s = ZOOM_MIN; x = 0; y = 0; }
    img.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    cadre.classList.toggle('vn-zoome', s > ZOOM_MIN);
    zoomAffiche.textContent = `${fmtZoom.format(s * 100)} %`;
  }
  /**
   * Zoome d'un facteur en gardant immobile le point du cadre (cx, cy) ; par défaut, le centre.
   * @param {number} facteur @param {number} [cx] @param {number} [cy]
   */
  function zoomer(facteur, cx, cy) {
    const r = cadre.getBoundingClientRect();
    const qx = cx === undefined ? 0 : cx - (r.left + r.width / 2);
    const qy = cy === undefined ? 0 : cy - (r.top + r.height / 2);
    const s2 = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, s * facteur));
    x = qx - (qx - x) * (s2 / s);
    y = qy - (qy - y) * (s2 / s);
    s = s2;
    appliquer();
  }

  /** @param {string} url @param {string} ref */
  function ouvrir(url, ref) {
    /** @type {HTMLElement} */ (dlg.querySelector('#vn-titre')).textContent = `Photo de ${ref}`;
    img.src = url;
    img.alt = `Photo de ${ref}`;
    /** @type {HTMLAnchorElement} */ (dlg.querySelector('.vn-onglet')).href = url;
    s = 1;
    appliquer();
    dlg.showModal();
  }

  zone.addEventListener('click', (ev) => {
    const lien = /** @type {HTMLElement} */ (ev.target).closest('a[data-visionneuse]');
    if (!(lien instanceof HTMLAnchorElement) || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    ev.preventDefault();
    ouvrir(lien.href, lien.dataset.visionneuse ?? '');
  });

  dlg.addEventListener('click', (ev) => {
    const cible = /** @type {HTMLElement} */ (ev.target);
    const action = /** @type {HTMLElement | null} */ (cible.closest('[data-vn]'))?.dataset.vn;
    if (action === 'plus') zoomer(PAS);
    else if (action === 'moins') zoomer(1 / PAS);
    else if (action === 'ajuster') { s = 1; appliquer(); }
    else if (action === 'fermer' || (cible === cadre && !deplace)) dlg.close(); // clic à côté de la photo
  });
  cadre.addEventListener('dblclick', (ev) => (s > ZOOM_MIN ? (s = 1, appliquer()) : zoomer(2.5, ev.clientX, ev.clientY)));
  cadre.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    zoomer(ev.deltaY < 0 ? 1.2 : 1 / 1.2, ev.clientX, ev.clientY);
  }, { passive: false });

  // Glisser pour déplacer la photo agrandie.
  cadre.addEventListener('pointerdown', (ev) => {
    deplace = false;
    if (s <= ZOOM_MIN || ev.button !== 0) return;
    depart = { px: ev.clientX, py: ev.clientY, x, y };
    cadre.setPointerCapture(ev.pointerId);
  });
  cadre.addEventListener('pointermove', (ev) => {
    if (!depart) return;
    const dx = ev.clientX - depart.px, dy = ev.clientY - depart.py;
    if (Math.abs(dx) + Math.abs(dy) > 3) deplace = true;
    x = depart.x + dx;
    y = depart.y + dy;
    appliquer();
  });
  const finGlisser = () => { depart = null; };
  cadre.addEventListener('pointerup', finGlisser);
  cadre.addEventListener('pointercancel', finGlisser);

  dlg.addEventListener('close', () => { img.removeAttribute('src'); });
}
