// Règles de saisie de la fiche (equipe/src/saisie.js). Lancer : npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changements, CONDITIONS, lireSaisie } from '../../equipe/src/saisie.js';

/** Formulaire vide, tel que le navigateur le renvoie pour une fiche jamais remplie. */
const VIDE = {
  condition_manuelle: '', etape: '', plateformes: [], vendu_sur: '', chemin_photos: '',
  titre: '', description: '', categorie_vinted: '', prix_publication: '', kiabi: false,
};

test('un prix tapé avec une virgule devient un nombre', () => {
  const { saisie, erreurs } = lireSaisie({ ...VIDE, prix_publication: '12,5' });
  assert.deepEqual(erreurs, {});
  assert.equal(saisie.prix_publication, 12.5);
});

test('un champ vide ou fait d’espaces est « non renseigné », un texte est rogné', () => {
  const { saisie } = lireSaisie({ ...VIDE, titre: '   ', categorie_vinted: '  Femme > Robes ' });
  assert.deepEqual(saisie, {
    condition_manuelle: null, etape: null, plateformes: null, vendu_sur: null, chemin_photos: null,
    titre: null, description: null, categorie_vinted: 'Femme > Robes', prix_publication: null, kiabi: false,
  });
});

test('un prix illisible ou négatif est refusé avec un message', () => {
  assert.equal(lireSaisie({ ...VIDE, prix_publication: 'douze' }).erreurs.prix_publication, 'Prix invalide : un nombre en euros, par exemple 12,50.');
  assert.equal(lireSaisie({ ...VIDE, prix_publication: '-3' }).erreurs.prix_publication, 'Prix invalide : un nombre en euros, par exemple 12,50.');
  assert.deepEqual(lireSaisie({ ...VIDE, prix_publication: '0' }).erreurs, {});
});

test('« Vendu sur » n’est accepté que pour une pièce à l’étape « vendu »', () => {
  assert.equal(lireSaisie({ ...VIDE, etape: 'publié', vendu_sur: 'Vinted' }).erreurs.vendu_sur, '« Vendu sur » demande l’étape « vendu ».');
  assert.equal(lireSaisie({ ...VIDE, vendu_sur: 'Vinted' }).erreurs.vendu_sur, '« Vendu sur » demande l’étape « vendu ».');
  assert.deepEqual(lireSaisie({ ...VIDE, etape: 'vendu', vendu_sur: 'Vinted' }).erreurs, {});
});

test('seuls les champs modifiés sont à envoyer ; l’ordre des plateformes ne compte pas', () => {
  const avant = lireSaisie({ ...VIDE, etape: 'publié', plateformes: ['Vinted', 'Beebs'], titre: 'Robe' }).saisie;
  const memes = lireSaisie({ ...VIDE, etape: 'publié', plateformes: ['Beebs', 'Vinted'], titre: 'Robe ' }).saisie;
  assert.deepEqual(changements(avant, memes), {});
  const apres = lireSaisie({ ...VIDE, etape: 'vendu', plateformes: ['Vinted', 'Beebs'], vendu_sur: 'Beebs', titre: 'Robe' }).saisie;
  assert.deepEqual(changements(avant, apres), { etape: 'vendu', vendu_sur: 'Beebs' });
});

test('le prix est arrondi au centime, comme la base le stocke', () => {
  assert.equal(lireSaisie({ ...VIDE, prix_publication: '12,555' }).saisie.prix_publication, 12.56);
  assert.equal(lireSaisie({ ...VIDE, prix_publication: '9,999' }).saisie.prix_publication, 10);
});

test('les conditions proposées sont celles que la base accepte (dernière migration qui les fixe)', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  const dossier = new URL('../../supabase/migrations/', import.meta.url);
  const fichiers = (await readdir(dossier)).filter((f) => f.endsWith('.sql')).sort();
  let derniere = null;
  for (const f of fichiers) {
    const sql = await readFile(new URL(f, dossier), 'utf8');
    for (const m of sql.matchAll(/condition_manuelle\s+in\s*\(([^)]*)\)/g)) derniere = m[1];
  }
  assert.deepEqual([...(derniere ?? '').matchAll(/'([^']*)'/g)].map((m) => m[1]), CONDITIONS);
});

test('la case Kiabi se lit en oui / non et ne s’envoie que si elle change', () => {
  const avant = lireSaisie(VIDE).saisie;
  const coche = lireSaisie({ ...VIDE, kiabi: true }).saisie;
  assert.equal(coche.kiabi, true);
  assert.deepEqual(changements(avant, coche), { kiabi: true });
  assert.deepEqual(changements(coche, lireSaisie({ ...VIDE, kiabi: true }).saisie), {});
});
