// Interface : connexion, navigation et pages. Présente ce que renvoie le cœur de calcul.
import { openEnvelope, openEnvelopeWithKey, WrongPasswordError } from './crypto.js';
import { createGisement, UNITES } from './core.js';
import { mountFilterBar } from './filtres-ui.js';
import { esc } from './format.js';
import { pageTonne } from './page-tonne.js';
import { pageHypotheses } from './page-hypotheses.js';
import { pageValeur, monterValeur } from './page-valeur.js';
import { pageAnalyses, monterAnalyses } from './page-analyses.js';
import { pagePrix } from './page-prix.js';
import { pageRecherche, monterRecherche } from './page-recherche.js';
import { pageCarton, monterCarton } from './page-carton.js';

/** @typedef {ReturnType<typeof createGisement>} Gisement */
/** @typedef {import('./filtres-ui.js').Etat} Etat */
/**
 * Une page : `render` produit son HTML ; `monter` (facultatif) branche ses interactions, retirées à l'affichage
 * suivant via `signal` ; `sansFiltres` masque la barre de filtres (la page porte sur toute la tonne).
 * @typedef {{id: string, label: string, render: (g: Gisement, etat: Etat) => string,
 *   monter?: (root: HTMLElement, g: Gisement, signal: AbortSignal, etat: Etat) => void, sansFiltres?: boolean}} Page
 */

const SESSION_KEY = 'valofrip-equipe-key';
const ETAT_KEY = 'valofrip-equipe-etat';
const LABEL_SUBMIT = 'Se connecter';

/** Les 7 pages, dans l'ordre de la navigation ; la première est la page d'accueil. @type {Page[]} */
const PAGES = [
  { id: 'tonne', label: 'La tonne', render: pageTonne },
  { id: 'hypotheses', label: 'Hypothèses vs réel', render: pageHypotheses, sansFiltres: true },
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

function readSessionKey() {
  try { return sessionStorage.getItem(SESSION_KEY); } catch { return null; }
}

/** @param {string | null} key */
function writeSessionKey(key) {
  try {
    if (key) sessionStorage.setItem(SESSION_KEY, key);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch { /* stockage indisponible : il faudra se reconnecter au rechargement */ }
}

/** @param {import('./core.js').RawData} data */
function enterApp(data) {
  gisement = createGisement(data);
  $('login').hidden = true;
  $('app').hidden = false;
  /** @type {HTMLAnchorElement} */ (document.querySelector('.brand')).href = HOME;
  $('nav').innerHTML = PAGES.map((p) => `<a href="#/${p.id}" data-page="${p.id}">${esc(p.label)}</a>`).join('');
  mountFilterBar($('filterbar'), gisement, etat, () => { saveEtat(); render(); });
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
  const id = location.hash.replace(/^#\//, '');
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
  document.title = `Valofrip – ${page.label}`;
  $('filterbar').hidden = !!page.sansFiltres;
  quitterPage.abort();
  quitterPage = new AbortController();
  $('page').innerHTML = page.render(gisement, etat);
  page.monter?.($('page'), gisement, quitterPage.signal, etat);
}

async function start() {
  // Le formulaire est intercepté avant tout chargement : il ne doit jamais partir tel quel.
  /** @type {Promise<import('./crypto.js').Envelope>} */
  const envelope = fetch('data.enc.json', { cache: 'no-cache' }).then((res) => {
    if (!res.ok) throw new Error(`Données introuvables (${res.status}).`);
    return res.json();
  });

  $('login-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const button = /** @type {HTMLButtonElement} */ ($('login-submit'));
    const password = /** @type {HTMLInputElement} */ ($('login-password')).value;
    button.disabled = true;
    button.textContent = 'Ouverture…';
    showError(null);
    try {
      const { data, sessionKey } = await openEnvelope(await envelope, password);
      writeSessionKey(sessionKey);
      enterApp(data);
    } catch (e) {
      showError(e instanceof Error ? e.message : 'Impossible d’ouvrir les données.');
    } finally {
      button.disabled = false;
      button.textContent = LABEL_SUBMIT;
    }
  });

  $('logout').addEventListener('click', () => {
    writeSessionKey(null);
    try { sessionStorage.removeItem(ETAT_KEY); } catch { /* rien à effacer */ }
    location.hash = '';
    location.reload();
  });

  window.addEventListener('hashchange', render);

  const saved = readSessionKey();
  if (!saved) return showLogin();
  try {
    enterApp(await openEnvelopeWithKey(await envelope, saved));
  } catch (e) {
    if (e instanceof WrongPasswordError) writeSessionKey(null);
    showLogin();
    if (!(e instanceof WrongPasswordError)) showError(e instanceof Error ? e.message : String(e));
  }
}

start();
