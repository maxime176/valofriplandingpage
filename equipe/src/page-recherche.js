// Page « Recherche vêtement » : saisir ou scanner une référence → le carton (bale) où se trouve la pièce.
// Reprend à l'identique la page de l'app Streamlit (bandeau de bale, alertes, fiche, contrôle des bales).
import { DEFAUTS } from './core.js';
import { SOUFFLERIES } from './referentiel.js';
import { esc, fmtDateHeure, fmtInt, lienFiche, lienTrosort, urlSure } from './format.js';
import { etiquettesSuivi, monterSuivi, signalerNonEnregistre, suivi, suiviModifie } from './fiche-suivi.js';

/** @typedef {ReturnType<typeof import('./core.js').createGisement>} Gisement */
/** @typedef {import('./core.js').Piece} Piece */

const HISTORIQUE_KEY = 'valofrip-equipe-historique';
const HISTORIQUE_MAX = 10;
const CHOIX_MAX = 50;

/**
 * État de la page, gardé le temps de la session :
 * la dernière saisie, la pièce affichée et les autres références consultées (les plus récentes d'abord).
 */
const etat = {
  saisie: '',
  /** @type {string | null} */
  courante: null,
  /** @type {string[]} */
  historique: (() => {
    try { return JSON.parse(sessionStorage.getItem(HISTORIQUE_KEY) ?? '[]'); } catch { return []; }
  })(),
};

/** La pièce affichée change : l'ancienne passe en tête de l'historique. @param {string | null} ref */
function afficherPiece(ref) {
  if (etat.courante && etat.courante !== ref) {
    etat.historique = [etat.courante, ...etat.historique.filter((r) => r !== etat.courante && r !== ref)].slice(0, HISTORIQUE_MAX);
  } else if (ref) {
    etat.historique = etat.historique.filter((r) => r !== ref);
  }
  etat.courante = ref;
  try { sessionStorage.setItem(HISTORIQUE_KEY, JSON.stringify(etat.historique)); } catch { /* sans stockage */ }
}

/**
 * Référence demandée par un lien vers la fiche (« #/recherche?ref=… », voir `adresseFiche`).
 * L'adresse redevient « #/recherche » sans nouvelle entrée d'historique : le retour arrière ramène à la page d'origine.
 */
function refDemandee() {
  const m = location.hash.match(/[?&]ref=([^&]*)/);
  if (!m) return null;
  history.replaceState(null, '', '#/recherche');
  return decodeURIComponent(m[1]);
}

/** @param {Gisement} g */
export function pageRecherche(g) {
  const ref = refDemandee();
  if (ref) {
    etat.saisie = ref;
    const trouves = g.rechercher(ref);
    afficherPiece(trouves.length === 1 ? trouves[0].ref : null);
  }
  return `
    <h1>Recherche vêtement</h1>
    <p class="lead">Saisissez ou scannez la référence du vêtement, puis Entrée : le carton (bale) où il est stocké s'affiche.
      La recherche porte sur toute la tonne, sans les filtres.</p>
    <form id="rv-form" class="rv-form" autocomplete="off">
      <label for="rv-q">Référence</label>
      <div class="rv-row">
        <input id="rv-q" name="q" type="search" placeholder="ex. A20261126_123456 ou 123456" spellcheck="false">
        <button type="submit">Rechercher</button>
      </div>
    </form>
    <div id="rv-resultat">${resultat(g)}</div>
    <div id="rv-historique">${historique(g)}</div>
    ${controle(g)}`;
}

/**
 * Branche les interactions de la page ; elles sont retirées quand on la quitte (`signal`).
 * @param {HTMLElement} root @param {Gisement} g @param {AbortSignal} signal
 */
export function monterRecherche(root, g, signal) {
  const input = /** @type {HTMLInputElement} */ (root.querySelector('#rv-q'));
  input.focus();
  const rafraichir = () => {
    /** @type {HTMLElement} */ (root.querySelector('#rv-resultat')).innerHTML = resultat(g);
    /** @type {HTMLElement} */ (root.querySelector('#rv-historique')).innerHTML = historique(g);
    monterSuivi(root, g, signal);
  };
  monterSuivi(root, g, signal);
  /** @param {string} saisie @param {boolean} [forcer] passer outre une saisie non enregistrée */
  const chercher = (saisie, forcer = false) => {
    if (!forcer && suiviModifie(root, g)) return signalerNonEnregistre(root, () => chercher(saisie, true));
    etat.saisie = saisie;
    const trouves = g.rechercher(saisie);
    afficherPiece(trouves.length === 1 ? trouves[0].ref : null);
    rafraichir();
  };
  root.querySelector('#rv-form')?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const saisie = input.value.trim();
    if (!saisie) return;
    input.value = ''; // prêt pour le scan suivant
    chercher(saisie);
    input.focus();
  }, { signal });
  root.addEventListener('click', (ev) => {
    const choix = /** @type {HTMLElement} */ (ev.target).closest('button[data-ref]');
    if (choix instanceof HTMLElement) {
      chercher(/** @type {string} */ (choix.dataset.ref));
      root.querySelector('#rv-resultat')?.scrollIntoView({ block: 'nearest' });
    }
  }, { signal });
}

/** @param {Gisement} g */
function resultat(g) {
  if (!etat.saisie) return '<p class="info">En attente d\'une référence.</p>';
  const trouves = g.rechercher(etat.saisie);
  if (!trouves.length) return `<p class="alerte erreur">Aucun vêtement trouvé pour « ${esc(etat.saisie)} ».</p>`;
  if (trouves.length > 1) {
    return `<p class="alerte">${fmtInt.format(trouves.length)} références contiennent « ${esc(etat.saisie)} » : choisissez la bonne.</p>
      <ul class="rv-choix">${trouves.slice(0, CHOIX_MAX).map((p) => `<li><button type="button" data-ref="${esc(p.ref)}">${esc(p.ref)}</button>
        <span class="muted">${esc(p.article)} · ${esc(p.marque)} · </span>${lienFiche(p.ref, 'fiche Trosort')}</li>`).join('')}</ul>
      ${trouves.length > CHOIX_MAX ? `<p class="note">Seules les ${CHOIX_MAX} premières sont listées : précisez la saisie.</p>` : ''}`;
  }
  const p = trouves[0];
  return bandeau(p) + alertes(p) + fiche(p);
}

/** @param {Piece} p */
function bandeau(p) {
  const couleur = SOUFFLERIES.find((s) => s.num === p.soufflerie)?.couleur ?? '#999';
  const [num, titre, detail] = p.bale
    ? [String(p.bale.serial), p.bale.nom, `Scellée le ${fmtDateHeure(p.bale.scellee)} · ${fmtInt.format(p.bale.items)} pièces`]
    : ['?', 'Bale en cours (non scellée)', 'Aucune bale de cette soufflerie n\'a été scellée après le scan'];
  return `
    <section class="bale-banner" style="--bale:${couleur}" aria-label="Carton de la pièce">
      <div class="bale-num"><span>BALE N°</span><strong>${esc(num)}</strong></div>
      <div class="bale-texte">
        <div class="bale-titre">${esc(titre)}</div>
        <div>${esc(detail)}</div>
        <div>Sorting reason : <b>${esc(p.sortingReason)}</b> · soufflerie ${p.soufflerie}</div>
        <div class="bale-ref">Réf. ${esc(p.ref)} · scannée le ${esc(fmtDateHeure(p.scanne, true))}</div>
      </div>
    </section>`;
}

/** @param {Piece} p */
function alertes(p) {
  let html = '';
  if (p.recategorise) {
    html += `<p class="info">Pièce recatégorisée à la main : soufflée initialement en « ${esc(p.sortingLabel)} » (soufflerie ${p.sortingNbr ?? '?'}),
      puis déplacée en « ${esc(p.sortingReason)} ». Elle n'apparaît pas dans le contenu Trosort de la ${p.bale ? `bale ${p.bale.serial}` : 'bale en cours'}.</p>`;
  }
  if (p.aVerifier && p.bale) {
    const suivante = p.baleSuivante != null ? `la bale ${p.baleSuivante}` : 'la bale en cours';
    html += `<p class="alerte">Pièce scannée juste avant le scellage de la bale ${p.bale.serial} : si elle n'y est pas, vérifier ${suivante}.</p>`;
  }
  return html;
}

/** @param {Piece} p */
function fiche(p) {
  const prix = (/** @type {number | null} */ v) => (v == null ? '–' : `${Math.round(v)} €`);
  const photo = urlSure(p.photo);
  const lignes = [
    ['Catalogue', p.catalogue.join(' › ') || '–'],
    ['Genre', p.genre],
    ['Taille', p.taille],
    ['Marque', `${p.marque}${p.brandTierBrut != null ? ` (brand tier ${p.brandTierBrut})` : ''}`],
    ['État', p.etat],
    ['Matières', p.matieresBrutes || '–'],
    ['Couleurs', p.couleursBrutes || '–'],
    ['Scanné le', fmtDateHeure(p.scanne)],
    ['Validé par', p.validePar === 'Non validé' ? '–' : p.validePar],
  ];
  const defauts = Object.keys(DEFAUTS).filter((k) => p.defauts[k]).map((k) => `${DEFAUTS[k].toLowerCase()} ×${p.defauts[k]}`);
  return `
    <section class="rv-fiche">
      <div class="rv-photo">
        ${photo ? `<a href="${esc(photo)}" target="_blank" rel="noopener" data-visionneuse="${esc(p.ref)}" aria-label="Agrandir la photo de ${esc(p.ref)}"><img src="${esc(photo)}" alt="Photo de ${esc(p.ref)}" loading="lazy"></a>
          <a class="bouton" href="${esc(photo)}" target="_blank" rel="noopener" data-visionneuse="${esc(p.ref)}">Agrandir la photo</a>`
          : '<p class="info">Pas de photo disponible.</p>'}
        <a class="bouton" href="${esc(lienTrosort(p.ref))}" target="_blank" rel="noopener">Fiche Trosort</a>
      </div>
      <div class="rv-infos">
        <h2>${esc(p.article)} · ${esc(p.marque)}</h2>
        <div class="kpis kpis-3">
          <div class="kpi"><div class="kpi-label">Prix (v0)</div><div class="kpi-value">${prix(p.prixV0)}</div></div>
          <div class="kpi"><div class="kpi-label">Prix (v2)</div><div class="kpi-value">${prix(p.prixV2)}</div></div>
          <div class="kpi"><div class="kpi-label">Défauts</div><div class="kpi-value">${fmtInt.format(p.nbDefauts)}</div></div>
        </div>
        <dl class="rv-liste">${lignes.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        ${defauts.length
          ? `<p><b>Défauts détectés</b> : ${esc(defauts.join(', '))}</p><p class="note">À vérifier visuellement avant mise sous colis.</p>`
          : '<p class="succes">Aucun défaut détecté.</p>'}
      </div>
    </section>
    ${suivi(p)}`;
}

/** @param {Gisement} g */
function historique(g) {
  const anciennes = etat.historique.map((r) => g.piece(r)).filter((p) => p != null);
  if (!anciennes.length) return '';
  return `
    <section class="card">
      <h2>Dernières références consultées</h2>
      <table class="tableau">
        <thead><tr><th>Référence</th><th>Bale</th><th>Sorting reason</th><th>Type</th><th>Marque</th><th>Suivi</th><th></th></tr></thead>
        <tbody>${anciennes.map((p) => `<tr>
          <td><button type="button" class="lien" data-ref="${esc(p.ref)}">${esc(p.ref)}</button></td>
          <td>${esc(p.carton)}</td><td>${esc(p.sortingReason)}</td>
          <td>${esc(p.article)}</td><td>${esc(p.marque)}</td><td>${etiquettesSuivi(p)}</td><td>${lienFiche(p.ref, 'fiche Trosort')}</td></tr>`).join('')}</tbody>
      </table>
    </section>`;
}

/** @param {Gisement} g */
function controle(g) {
  const { bales, enCours } = g.controleBales();
  return `
    <details class="card rv-controle">
      <summary>Contrôle des bales : pièces déclarées par Trosort vs pièces affectées par l'app</summary>
      <table class="tableau">
        <thead><tr><th>Bale</th><th>Soufflerie</th><th>Type</th><th>Scellée le</th><th class="num">Items (Trosort)</th><th class="num">Affectées</th><th class="num">Écart</th></tr></thead>
        <tbody>${bales.map((b) => `<tr><td>${b.serial}</td><td>${b.soufflerie}</td><td>${esc(b.nom)}</td><td>${esc(fmtDateHeure(b.scellee))}</td>
          <td class="num">${b.items}</td><td class="num">${b.affectees}</td><td class="num">${b.ecart > 0 ? '+' : ''}${b.ecart}</td></tr>`).join('')}</tbody>
      </table>
      <p class="note">${fmtInt.format(enCours)} pièces scannées après la dernière bale scellée de leur soufflerie (bale en cours).
        Écart positif = plus de pièces scannées que de pièces déclarées dans la bale (pièces recatégorisées à la main et déplacées :
        Trosort ne met pas à jour le contenu de la bale).</p>
    </details>`;
}
