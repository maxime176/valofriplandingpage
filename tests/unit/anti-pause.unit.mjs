// Anti-pause Supabase (scripts/anti-pause.mjs) : appel de ping() et échec visible. Lancer : npm run test:unit
// Le script est lancé pour de vrai contre un faux Supabase local ; aucun appel ne part vers la vraie base.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const SCRIPT = new URL('../../scripts/anti-pause.mjs', import.meta.url).pathname;

/**
 * Faux Supabase : chaque appel reçoit la réponse suivante de la liste (la dernière se répète).
 * @param {{statut: number, corps: string}[]} reponses
 */
async function fauxSupabase(reponses) {
  /** @type {{chemin: string, methode: string, cle: string | undefined}[]} */
  const appels = [];
  const serveur = createServer((req, res) => {
    appels.push({ chemin: req.url ?? '', methode: req.method ?? '', cle: /** @type {string | undefined} */ (req.headers.apikey) });
    const r = reponses[Math.min(appels.length - 1, reponses.length - 1)];
    res.writeHead(r.statut, { 'Content-Type': 'application/json' }).end(r.corps);
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', () => ok(undefined)));
  const adresse = /** @type {import('node:net').AddressInfo} */ (serveur.address());
  return { url: `http://127.0.0.1:${adresse.port}`, appels, fermer: () => serveur.close() };
}

/** Lance le script ; renvoie son code de sortie et ce qu'il a écrit. @param {Record<string, string>} env */
function lancer(env) {
  return new Promise((ok) => {
    execFile(process.execPath, [SCRIPT], { env: { ...process.env, PAUSE_MS: '10', ...env } }, (err, stdout, stderr) =>
      ok({ code: err ? /** @type {any} */ (err).code : 0, sortie: stdout + stderr }));
  });
}

test('la base répond : ping() est appelé avec la clé publique et le script réussit', async () => {
  const s = await fauxSupabase([{ statut: 200, corps: '1' }]);
  const r = await lancer({ SUPABASE_URL: s.url, SUPABASE_CLE: 'cle-test' });
  s.fermer();
  assert.equal(r.code, 0, r.sortie);
  assert.deepEqual(s.appels, [{ chemin: '/rest/v1/rpc/ping', methode: 'POST', cle: 'cle-test' }]);
  assert.match(r.sortie, /ping\(\) a répondu/);
});

test('une erreur passagère est rattrapée par un nouvel essai', async () => {
  const s = await fauxSupabase([{ statut: 503, corps: '{"message":"réveil en cours"}' }, { statut: 200, corps: '1' }]);
  const r = await lancer({ SUPABASE_URL: s.url, SUPABASE_CLE: 'cle-test' });
  s.fermer();
  assert.equal(r.code, 0, r.sortie);
  assert.equal(s.appels.length, 2);
});

test('la base répond toujours en erreur : le script échoue, avec un message clair', async () => {
  const s = await fauxSupabase([{ statut: 500, corps: '{"message":"panne"}' }]);
  const r = await lancer({ SUPABASE_URL: s.url, SUPABASE_CLE: 'cle-test', ESSAIS: '3' });
  s.fermer();
  assert.equal(r.code, 1);
  assert.equal(s.appels.length, 3);
  assert.match(r.sortie, /HTTP 500/);
  assert.match(r.sortie, /La base Supabase ne répond pas/);
});

test('une réponse inattendue (pas 1) compte comme un échec', async () => {
  const s = await fauxSupabase([{ statut: 200, corps: '"autre chose"' }]);
  const r = await lancer({ SUPABASE_URL: s.url, SUPABASE_CLE: 'cle-test', ESSAIS: '1' });
  s.fermer();
  assert.equal(r.code, 1);
  assert.match(r.sortie, /réponse inattendue/);
});

test('la base est injoignable : le script échoue', async () => {
  const s = await fauxSupabase([{ statut: 200, corps: '1' }]);
  s.fermer(); // port libre : plus personne n'y répond
  const r = await lancer({ SUPABASE_URL: s.url, SUPABASE_CLE: 'cle-test', ESSAIS: '2' });
  assert.equal(r.code, 1);
  assert.match(r.sortie, /La base Supabase ne répond pas/);
});

test('un nombre d’essais illisible garde la valeur par défaut au lieu de n’appeler personne', async () => {
  const s = await fauxSupabase([{ statut: 200, corps: '1' }]);
  const r = await lancer({ SUPABASE_URL: s.url, SUPABASE_CLE: 'cle-test', ESSAIS: 'abc' });
  s.fermer();
  assert.equal(r.code, 0, r.sortie);
  assert.equal(s.appels.length, 1);
});

test('le projet et la clé par défaut sont ceux du site (equipe/src/supabase.js)', async () => {
  const script = await readFile(SCRIPT, 'utf8');
  const site = await readFile(new URL('../../equipe/src/supabase.js', import.meta.url), 'utf8');
  /** @param {string} texte @param {RegExp} motif */
  const valeur = (texte, motif) => texte.match(motif)?.[1];
  assert.equal(valeur(script, /SUPABASE_URL \?\? '([^']+)'/), valeur(site, /SUPABASE_URL = '([^']+)'/));
  assert.equal(valeur(script, /SUPABASE_CLE \?\? '([^']+)'/), valeur(site, /SUPABASE_KEY = '([^']+)'/));
});
