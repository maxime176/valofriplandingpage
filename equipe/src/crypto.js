// Déchiffrement de l'enveloppe produite par build.py (PBKDF2-SHA256 + AES-256-GCM, contenu gzippé).
// Fonctionne dans le navigateur et dans Node (API WebCrypto native).

/** @typedef {import('./core.js').RawData} RawData */

/**
 * @typedef {{v: number, kdf: string, iter: number, salt: string, iv: string, ct: string}} Envelope
 */

const MIN_ITERATIONS = 100_000;

export class WrongPasswordError extends Error {
  constructor() {
    super('Mot de passe incorrect.');
    this.name = 'WrongPasswordError';
  }
}

/** @param {string} text */
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
/** @param {ArrayBuffer} buf */
const toBase64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));

/** @param {Envelope} env */
function checkEnvelope(env) {
  if (env.v !== 1 || env.kdf !== 'PBKDF2-SHA256' || !(env.iter >= MIN_ITERATIONS)) {
    throw new Error('Fichier de données dans un format inconnu.');
  }
}

/**
 * Ouvre l'enveloppe avec le mot de passe. Renvoie les données et une clé à garder pour la session.
 * @param {Envelope} env
 * @param {string} password
 * @returns {Promise<{data: RawData, sessionKey: string}>}
 */
export async function openEnvelope(env, password) {
  checkEnvelope(env);
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(env.salt), iterations: env.iter },
    material,
    256,
  );
  const sessionKey = toBase64(bits);
  return { data: await openEnvelopeWithKey(env, sessionKey), sessionKey };
}

/**
 * Ouvre l'enveloppe avec une clé de session déjà dérivée.
 * @param {Envelope} env
 * @param {string} sessionKey
 * @returns {Promise<RawData>}
 */
export async function openEnvelopeWithKey(env, sessionKey) {
  checkEnvelope(env);
  const key = await crypto.subtle.importKey('raw', fromBase64(sessionKey), 'AES-GCM', false, ['decrypt']);
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(env.iv) }, key, fromBase64(env.ct));
  } catch {
    // AES-GCM authentifie le contenu : un échec signifie une mauvaise clé (ou un fichier altéré).
    throw new WrongPasswordError();
  }
  const stream = new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text());
}
