// Saisie portée par les pièces du gisement (equipe/src/core.js). Lancer : npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGisement } from '../../equipe/src/core.js';

const COLONNES = ['ref', 'scanned', 'sorting_reason', 'price_v0', 'condition_manuelle', 'etape', 'plateformes',
  'vendu_sur', 'chemin_photos', 'titre', 'description', 'categorie_vinted', 'prix_publication', 'modifie_le'];

/** Deux pièces : A déjà suivie, B jamais touchée. */
function gisement() {
  return createGisement({
    pieces: {
      columns: COLONNES,
      rows: [
        ['A1', '2026-11-26 10:00:00', 'x', 10, 'ok', 'publié', ['Vinted'], null, 'D:\\photos\\A1', 'Robe', null, 'Femme > Robes', 12.5,
          '2026-12-08T21:00:00+00:00'],
        ['B2', '2026-11-26 09:00:00', 'x', 4, null, null, null, null, null, null, null, null, null, null],
      ],
    },
    bales: { columns: ['bale_serial', 'blower', 'bale', 'sealed_at', 'items', 'closed_by', 'scenario'], rows: [] },
    referentiel: /** @type {any} */ ({ pesees: { ecremeAvantMachine: {}, creme: {}, misDeCote: 0, ecremeMachine: {} }, hypotheses: {} }),
  });
}

test('une pièce lue en base garde sa saisie et sa date de modification', () => {
  const a = gisement().piece('A1');
  assert.deepEqual(a?.saisie, {
    condition_manuelle: 'ok', etape: 'publié', plateformes: ['Vinted'], vendu_sur: null,
    chemin_photos: 'D:\\photos\\A1', titre: 'Robe', description: null, categorie_vinted: 'Femme > Robes', prix_publication: 12.5,
    kiabi: false, // colonne absente : pas Kiabi
  });
  assert.equal(a?.modifieLe, '2026-12-08T21:00:00+00:00');
  assert.equal(gisement().piece('B2')?.saisie.etape, null);
  assert.equal(gisement().piece('B2')?.modifieLe, null);
});

test('un enregistrement met la pièce à jour en mémoire, sans toucher aux autres champs', () => {
  const g = gisement();
  g.appliquerSaisie('a1', { etape: 'vendu', vendu_sur: 'Vinted' }, '2026-12-08T22:30:00+00:00');
  const a = g.piece('A1');
  assert.equal(a?.saisie.etape, 'vendu');
  assert.equal(a?.saisie.vendu_sur, 'Vinted');
  assert.equal(a?.saisie.titre, 'Robe');
  assert.equal(a?.modifieLe, '2026-12-08T22:30:00+00:00');
  assert.equal(g.rechercher('A1')[0].saisie.etape, 'vendu');
});
