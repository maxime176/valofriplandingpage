// Accès à la base Supabase : connexion du compte partagé, session, lecture des tables.
// Appels directs à l'API REST de Supabase (pas de bibliothèque à charger).
// La clé publique est faite pour être visible : sans connexion, la base ne renvoie rien (Row Level Security).

/** @typedef {import('./core.js').RawData} RawData */
/** @typedef {{access_token: string, refresh_token: string, expires_at: number}} Session */

export const SUPABASE_URL = 'https://oxyinnnxapsvhavbuwef.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_Gqe-gzaJd7_HZFP6S5QzBQ_oGigZNLi';
export const IDENTIFIANT_PAR_DEFAUT = 'contact@valofrip.fr';

const SESSION_KEY = 'valofrip-equipe-session';
/** Nombre maximal de lignes renvoyées par requête (limite de l'API Supabase). */
const PAGE = 1000;
/** Marge avant expiration du jeton d'accès pour le renouveler (secondes). */
const MARGE_EXPIRATION = 60;

export class IdentifiantsInvalidesError extends Error {
  constructor() {
    super('Identifiant ou mot de passe incorrect.');
    this.name = 'IdentifiantsInvalidesError';
  }
}

/** @type {Session | null} */
let session = null;

function lireSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
    return s && typeof s.refresh_token === 'string' ? /** @type {Session} */ (s) : null;
  } catch { return null; }
}

/** @param {Session | null} s */
function ecrireSession(s) {
  session = s;
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch { /* sans stockage, la session vit le temps de la page */ }
}

/** @param {string} chemin @param {RequestInit} [init] */
async function appel(chemin, init = {}) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}${chemin}`, { ...init, headers: { apikey: SUPABASE_KEY, ...init.headers } });
  } catch {
    throw new Error('Base de données injoignable. Vérifiez la connexion internet.');
  }
  return res;
}

/** @param {'password' | 'refresh_token'} grant @param {Record<string, string>} corps */
async function obtenirJeton(grant, corps) {
  const res = await appel(`/auth/v1/token?grant_type=${grant}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corps),
  });
  if (res.status === 400 || res.status === 401) throw new IdentifiantsInvalidesError();
  if (!res.ok) throw new Error(`Connexion impossible (${res.status}).`);
  const j = await res.json();
  ecrireSession({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at });
}

/** Connexion avec l'identifiant et le mot de passe. @param {string} email @param {string} password */
export async function seConnecter(email, password) {
  await obtenirJeton('password', { email, password });
}

/** Reprend la session gardée dans le navigateur. Renvoie false s'il n'y en a pas ou si elle a expiré. */
export async function reprendreSession() {
  const s = lireSession();
  if (!s) return false;
  try {
    await obtenirJeton('refresh_token', { refresh_token: s.refresh_token });
    return true;
  } catch (e) {
    if (e instanceof IdentifiantsInvalidesError) ecrireSession(null);
    else throw e;
    return false;
  }
}

export function seDeconnecter() {
  const s = session;
  ecrireSession(null);
  if (s) appel('/auth/v1/logout', { method: 'POST', headers: { Authorization: `Bearer ${s.access_token}` } }).catch(() => {});
}

/** Jeton d'accès valide, renouvelé s'il expire bientôt. */
async function jeton() {
  if (!session) throw new Error('Session expirée : reconnectez-vous.');
  if (session.expires_at - MARGE_EXPIRATION < Date.now() / 1000) {
    await obtenirJeton('refresh_token', { refresh_token: session.refresh_token });
  }
  return /** @type {Session} */ (session).access_token;
}

/**
 * Toutes les lignes d'une table, page par page.
 * @param {string} table @param {string} ordre colonne de tri, ex. « ref.asc »
 * @returns {Promise<Record<string, unknown>[]>}
 */
async function lireTable(table, ordre) {
  /** @type {Record<string, unknown>[]} */
  const lignes = [];
  for (let debut = 0; ; debut += PAGE) {
    const res = await appel(`/rest/v1/${table}?select=*&order=${ordre}&limit=${PAGE}&offset=${debut}`, {
      headers: { Authorization: `Bearer ${await jeton()}`, Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`Lecture de « ${table} » impossible (${res.status}).`);
    const page = await res.json();
    lignes.push(...page);
    if (page.length < PAGE) return lignes;
  }
}

/** Objets → table colonnes / lignes, la forme qu'attend le cœur de calcul. @param {Record<string, unknown>[]} objets */
function enTable(objets) {
  const columns = Object.keys(objets[0] ?? {});
  return { columns, rows: objets.map((o) => columns.map((c) => /** @type {any} */ (o[c]) ?? null)) };
}

/** Lit les trois tables et les rassemble. @returns {Promise<RawData>} */
export async function chargerDonnees() {
  const [pieces, bales, referentiel] = await Promise.all([
    lireTable('pieces', 'scanned.desc,ref.asc'), // ordre du fichier d'origine : scan le plus récent d'abord
    lireTable('bales', 'bale_serial.desc'),
    lireTable('referentiel', 'cle.asc'),
  ]);
  return {
    pieces: enTable(pieces),
    bales: enTable(bales),
    referentiel: /** @type {any} */ (Object.fromEntries(referentiel.map((r) => [r.cle, r.valeur]))),
  };
}

/**
 * Enregistre des champs de saisie d'une pièce. Renvoie la date de modification posée par la base.
 * @param {string} ref @param {Partial<import('./saisie.js').Saisie>} changements
 * @returns {Promise<string | null>}
 */
export async function enregistrerSaisie(ref, changements) {
  const res = await appel(`/rest/v1/pieces?ref=eq.${encodeURIComponent(ref)}&select=modifie_le`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${await jeton()}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify(changements),
  });
  if (!res.ok) throw new Error(`Enregistrement impossible (${res.status}). Réessayez.`);
  const [ligne] = await res.json();
  if (!ligne) throw new Error('Enregistrement impossible : pièce introuvable ou droits insuffisants.');
  return ligne.modifie_le ?? null;
}

/** Pièces par requête groupée : l'adresse reste courte (≈ 2 000 caractères). */
const LOT = 100;

/**
 * Enregistre les mêmes changements sur plusieurs pièces, par lots de LOT. Après chaque lot réussi, `apresLot`
 * reçoit les pièces enregistrées et leur date de modification ; une erreur arrête là (les lots déjà faits restent).
 * @param {string[]} refs @param {Partial<import('./saisie.js').Saisie>} changements
 * @param {(lignes: {ref: string, modifie_le: string | null}[]) => void} apresLot
 */
export async function enregistrerEnMasse(refs, changements, apresLot) {
  for (let debut = 0; debut < refs.length; debut += LOT) {
    const lot = refs.slice(debut, debut + LOT).map(encodeURIComponent).join(',');
    const res = await appel(`/rest/v1/pieces?ref=in.(${lot})&select=ref,modifie_le`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${await jeton()}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify(changements),
    });
    if (!res.ok) throw new Error(`Enregistrement impossible (${res.status}). Réessayez.`);
    apresLot(await res.json());
  }
}
