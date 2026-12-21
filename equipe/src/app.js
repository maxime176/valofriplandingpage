// Interface : connexion, navigation et pages. Présente ce que renvoie le cœur de calcul.
import { chargerDonnees, IDENTIFIANT_PAR_DEFAUT, reprendreSession, seConnecter, seDeconnecter } from './supabase.js';
import { createGisement, UNITES } from './core.js';
import { mountFilterBar } from './filtres-ui.js';
import { esc } from './format.js';
import { pageTonne } from './page-tonne.js';
import { pageHypotheses, monterHypotheses } from './page-hypotheses.js';
import { brancherCamemberts } from './camembert-ui.js';
import { brancherVisionneuse } from './visionneuse.js';
import { pageValeur, monterValeur } from './page-valeur.js';
import { pageAnalyses, monterAnalyses } from './page-analyses.js';
import { pagePrix } from './page-prix.js';
import { pageRecherche, monterRecherche } from './page-recherche.js';
import { pageCarton, monterCarton } from './page-carton.js';
import { signalerNonEnregistre, suiviModifie } from './fiche-suivi.js';

/** @typedef {ReturnType<typeof createGisement>} Gisement */
/** @typedef {import('./filtres-ui.js').Etat} Etat */
/**
 * Une page : `render` produit son HTML ; `monter` (facultatif) branche ses interactions, retirées à l'affichage
 * suivant via `signal` ; `sansFiltres` masque la barre de filtres (la page porte sur toute la tonne).
 * @typedef {{id: string, label: string, render: (g: Gisement, etat: Etat) => string,
 *   monter?: (root: HTMLElement, g: Gisement, signal: AbortSignal, etat: Etat) => void, sansFiltres?: boolean}} Page
 */

const ETAT_KEY = 'valofrip-equipe-etat';
const LABEL_SUBMIT = 'Se connecter';

/** Les 7 pages, dans l'ordre de la navigation ; la première est la page d'accueil. @type {Page[]} */
const PAGES = [
  { id: 'tonne', label: 'La tonne', render: pageTonne },
  { id: 'hypotheses', label: 'Hypothèses vs réel', render: pageHypotheses, monter: monterHypotheses, sansFiltres: true },
  { id: 'valeur', label: 'Valeur de la tonne', render: pageValeur, monter: monterValeur },
  { id: 'analyses', label: 'Analyses', render: pageAnalyses, monter: monterAnalyses },
  { id: 'prix', label: 'Fiabilité des prix', render: pagePrix },
  { id: 'recherche', label: 'Recherche vêtement', render: pageRecherche, monter: monterRecherche, sansFiltres: true },
  { id: 'carton', label: 'Contenu carton', render: pageCarton, monter: monterCarton, sansFiltres: true },
];
const HOME = `#/${PAGES[0].id}`;

/** @param {string} id */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

/** @type {Gisement | null} */
let gisement = null;
/** Retire les interactions de la page précédente. */
let quitterPage = new AbortController();
/** Page à l'écran ; `null` avant la connexion. @type {string | null} */
let pageAffichee = null;
/** Navigation confirmée malgré une saisie non enregistrée (« Abandonner »). */
let forcerNavigation = false;
/** Barre de filtres montée, et nombre de saisies pris en compte dans ses comptes. */
let barre = /** @type {ReturnType<typeof mountFilterBar> | null} */ (null);
let saisiesComptees = 0;
/** Sélecteurs Pièces / kg des camemberts et visionneuse des photos : branchés une seule fois sur la zone des pages. */
let camembertsBranches = false;

/** État partagé par toutes les pages : filtres globaux et unité. Conservé le temps de la session. @type {Etat} */
const etat = (() => {
  try {
    const e = JSON.parse(sessionStorage.getItem(ETAT_KEY) ?? 'null');
    if (e && typeof e.filtres === 'object' && UNITES.some((u) => u.id === e.unite)) return e;
  } catch { /* état illisible : on repart de zéro */ }
  return { filtres: {}, unite: 'pieces' };
})();

function saveEtat() {
  try { sessionStorage.setItem(ETAT_KEY, JSON.stringify(etat)); } catch { /* sans stockage, l'état vit le temps de la page */ }
}

/** @param {import('./core.js').RawData} data */
function enterApp(data) {
  gisement = createGisement(data);
  $('login').hidden = true;
  $('app').hidden = false;
  /** @type {HTMLAnchorElement} */ (document.querySelector('.brand')).href = HOME;
  $('nav').innerHTML = PAGES.map((p) => `<a href="#/${p.id}" data-page="${p.id}">${esc(p.label)}</a>`).join('');
  saisiesComptees = 0;
  if (!camembertsBranches) { brancherCamemberts($('page')); brancherVisionneuse($('page')); camembertsBranches = true; }
  barre = mountFilterBar($('filterbar'), gisement, etat, () => { saveEtat(); render(); });
  if (!location.hash) location.hash = HOME;
  render();
}

function showLogin() {
  $('app').hidden = true;
  $('login').hidden = false;
  $('login-password').focus();
}

/** @param {string | null} message */
function showError(message) {
  const el = $('login-error');
  el.textContent = message ?? '';
  el.hidden = !message;
}

function currentPage() {
  const id = location.hash.replace(/^#\//, '').split('?')[0]; // « #/recherche?ref=… » : page recherche
  return PAGES.find((p) => p.id === id) ?? PAGES[0];
}

function render() {
  if (!gisement) return;
  const page = currentPage();
  for (const a of $('nav').querySelectorAll('a')) {
    if (a.dataset.page === page.id) {
      a.setAttribute('aria-current', 'page');
      a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else {
      a.removeAttribute('aria-current');
    }
  }
  pageAffichee = page.id;
  if (barre && saisiesComptees !== gisement.nbSaisies()) {
    saisiesComptees = gisement.nbSaisies();
    barre.rafraichirComptes();
  }
  document.title = `Valofrip – ${page.label}`;
  $('filterbar').hidden = !!page.sansFiltres;
  quitterPage.abort();
  quitterPage = new AbortController();
  $('page').innerHTML = page.render(gisement, etat);
  page.monter?.($('page'), gisement, quitterPage.signal, etat);
}

/** Une fiche a-t-elle une saisie non enregistrée ? */
const saisieEnCours = () => !!gisement && suiviModifie($('page'), gisement);

/** Changement de page : une saisie non enregistrée retient la page jusqu'à « Abandonner ». */
function surNavigation() {
  const cible = currentPage().id;
  if (!forcerNavigation && pageAffichee && cible !== pageAffichee && saisieEnCours()) {
    history.replaceState(null, '', `#/${pageAffichee}`); // sans déclencher de nouveau changement de page
    signalerNonEnregistre($('page'), () => { forcerNavigation = true; location.hash = `#/${cible}`; });
    return;
  }
  forcerNavigation = false;
  render();
}

function seDeconnecterEtRecharger() {
  seDeconnecter();
  try { sessionStorage.removeItem(ETAT_KEY); } catch { /* rien à effacer */ }
  location.hash = '';
  location.reload();
}

/** @param {boolean} visible */
function showChargement(visible) {
  $('chargement').hidden = !visible;
}

/** Lit la base puis ouvre l'espace. */
async function ouvrir() {
  showChargement(true);
  try {
    enterApp(await chargerDonnees());
  } finally {
    showChargement(false);
  }
}

async function start() {
  // Le formulaire est intercepté avant tout chargement : il ne doit jamais partir tel quel.
  /** @type {HTMLInputElement} */ ($('login-user')).value ||= IDENTIFIANT_PAR_DEFAUT;
  $('login-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const button = /** @type {HTMLButtonElement} */ ($('login-submit'));
    const email = /** @type {HTMLInputElement} */ ($('login-user')).value.trim();
    const password = /** @type {HTMLInputElement} */ ($('login-password')).value;
    button.disabled = true;
    button.textContent = 'Connexion…';
    showError(null);
    try {
      await seConnecter(email, password);
      $('login').hidden = true;
      await ouvrir();
    } catch (e) {
      showLogin();
      showError(e instanceof Error ? e.message : 'Impossible d’ouvrir les données.');
    } finally {
      button.disabled = false;
      button.textContent = LABEL_SUBMIT;
    }
  });

  $('logout').addEventListener('click', () => {
    if (saisieEnCours()) return signalerNonEnregistre($('page'), seDeconnecterEtRecharger);
    seDeconnecterEtRecharger();
  });

  window.addEventListener('hashchange', surNavigation);
  // Saisies enregistrées sans changer de page (cases Kiabi d'Analyses) : la barre de filtres recompte.
  document.addEventListener('valofrip:saisies', () => {
    if (!barre || !gisement) return;
    saisiesComptees = gisement.nbSaisies();
    barre.rafraichirComptes();
  });

  try {
    if (!(await reprendreSession())) return showLogin();
    await ouvrir();
  } catch (e) {
    showLogin();
    showError(e instanceof Error ? e.message : String(e));
  }
}

start();
