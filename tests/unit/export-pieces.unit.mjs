// Contenu de l'export CSV de toutes les pièces (equipe/src/export-pieces.js). Lancer : npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGisement } from '../../equipe/src/core.js';
import { tableExport } from '../../equipe/src/export-pieces.js';

const COLONNES = ['ref', 'scanned', 'brand', 'price_v0', 'price_confidence', 'condition_manuelle', 'etape', 'plateformes', 'vendu_sur',
  'chemin_photos', 'titre', 'description', 'categorie_vinted', 'prix_publication', 'kiabi', 'modifie_le'];

function gisement() {
  return createGisement({
    pieces: {
      columns: COLONNES,
      rows: [
        ['A1', '2026-11-26 10:00:00', 'Sézane', 25, 0.8, 'ok', 'publié', ['Vinted', 'Beebs'], null, 'D:\\photos\\A1', 'Robe', null, 'Femme > Robes', 24.9,
          true, '2026-12-08T21:00:00+00:00'],
        ['B2', '2026-11-26 09:00:00', null, 4, null, null, null, null, null, null, null, null, null, null, null, null],
      ],
    },
    bales: { columns: ['bale_serial', 'blower', 'bale', 'sealed_at', 'items', 'closed_by', 'scenario'], rows: [] },
    referentiel: /** @type {any} */ ({ pesees: { ecremeAvantMachine: {}, creme: {}, misDeCote: 0, ecremeMachine: {} }, hypotheses: {} }),
  });
}

test('l’export reprend toutes les pièces, colonnes de scan puis de saisie, quels que soient les filtres', () => {
  const g = gisement();
  const { entetes, lignes } = tableExport(g);
  assert.deepEqual(entetes, COLONNES);
  assert.deepEqual(lignes, [
    ['A1', '2026-11-26 10:00:00', 'Sézane', 25, 0.8, 'ok', 'publié', 'Vinted, Beebs', null, 'D:\\photos\\A1', 'Robe', null, 'Femme > Robes', 24.9,
      'true', '2026-12-08T21:00:00+00:00'],
    ['B2', '2026-11-26 09:00:00', null, 4, null, null, null, null, null, null, null, null, null, null, 'false', null], // sans valeur : non Kiabi
  ]);
});

test('l’export suit les saisies enregistrées depuis le chargement', () => {
  const g = gisement();
  g.appliquerSaisie('B2', { etape: 'brouillon', plateformes: ['Le Bon Coin'] }, '2026-12-08T23:10:00+00:00');
  const b2 = tableExport(g).lignes[1];
  assert.equal(b2[COLONNES.indexOf('etape')], 'brouillon');
  assert.equal(b2[COLONNES.indexOf('plateformes')], 'Le Bon Coin');
  assert.equal(b2[COLONNES.indexOf('modifie_le')], '2026-12-08T23:10:00+00:00');
});
