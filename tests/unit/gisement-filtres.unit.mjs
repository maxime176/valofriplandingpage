// Filtres sur la saisie (equipe/src/core.js). Lancer : npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGisement } from '../../equipe/src/core.js';

const COLONNES = ['ref', 'scanned', 'sorting_reason', 'price_v0', 'condition_manuelle', 'etape', 'plateformes', 'vendu_sur'];

/** Trois pièces : A publiée sur Vinted et Beebs, B vendue sur Vinted, C jamais touchée. */
function gisement() {
  return createGisement({
    pieces: {
      columns: COLONNES,
      rows: [
        ['A1', '2026-11-26 10:00:00', 'x', 10, 'ok', 'publié', ['Vinted', 'Beebs'], null],
        ['B2', '2026-11-26 09:00:00', 'x', 4, 'tache', 'vendu', ['Vinted'], 'Vinted'],
        ['C3', '2026-11-26 08:00:00', 'x', 6, null, null, null, null],
      ],
    },
    bales: { columns: ['bale_serial', 'blower', 'bale', 'sealed_at', 'items', 'closed_by', 'scenario'], rows: [] },
    referentiel: /** @type {any} */ ({ pesees: { ecremeAvantMachine: {}, creme: {}, misDeCote: 0, ecremeMachine: {} }, hypotheses: {} }),
  });
}
const refs = (/** @type {{ref: string}[]} */ ps) => ps.map((p) => p.ref);

test('filtrer par étape, « non renseigné » compris', () => {
  const g = gisement();
  assert.deepEqual(refs(g.filtrer({ etape: ['publié'] })), ['A1']);
  assert.deepEqual(refs(g.filtrer({ etape: ['non renseigné'] })), ['C3']);
  assert.deepEqual(refs(g.filtrer({ etape: ['publié', 'non renseigné'] })), ['A1', 'C3']);
});

test('filtrer par condition, plateformes (au moins une) et « vendu sur »', () => {
  const g = gisement();
  assert.deepEqual(refs(g.filtrer({ conditionManuelle: ['ok'], etape: ['publié'] })), ['A1']);
  assert.deepEqual(refs(g.filtrer({ conditionManuelle: ['non renseigné'] })), ['C3']);
  assert.deepEqual(refs(g.filtrer({ plateformes: ['Vinted'] })), ['A1', 'B2']);
  assert.deepEqual(refs(g.filtrer({ plateformes: ['Beebs'] })), ['A1']);
  assert.deepEqual(refs(g.filtrer({ plateformes: ['non renseigné'] })), ['C3']);
  assert.deepEqual(refs(g.filtrer({ venduSur: ['Vinted'] })), ['B2']);
});

test('les filtres de suivi proposent toutes les valeurs de la liste, comptes à jour après une saisie', () => {
  const g = gisement();
  const etapes = () => g.options('etape').map((o) => `${o.valeur}:${o.pieces}`);
  assert.deepEqual(etapes(), ['non renseigné:1', 'non publié:0', 'packshot généré:0', 'brouillon:0', 'publié:1', 'vendu:1']);
  g.appliquerSaisie('C3', { etape: 'brouillon' }, '2026-12-08T23:00:00+00:00');
  assert.deepEqual(etapes(), ['non renseigné:0', 'non publié:0', 'packshot généré:0', 'brouillon:1', 'publié:1', 'vendu:1']);
  assert.deepEqual(g.options('plateformes').map((o) => `${o.valeur}:${o.pieces}`),
    ['non renseigné:1', 'Vinted:2', 'Vestiaire Collectif:0', 'Beebs:1', 'Le Bon Coin:0']);
});

test('filtre Kiabi : oui / non ; une pièce sans valeur compte comme « non »', () => {
  const g = createGisement({
    pieces: {
      columns: ['ref', 'scanned', 'sorting_reason', 'price_v0', 'kiabi'],
      rows: [['K1', '2026-11-26 10:00:00', 'x', 10, true], ['K2', '2026-11-26 09:00:00', 'x', 4, false], ['K3', '2026-11-26 08:00:00', 'x', 6, null]],
    },
    bales: { columns: ['bale_serial', 'blower', 'bale', 'sealed_at', 'items', 'closed_by', 'scenario'], rows: [] },
    referentiel: /** @type {any} */ ({ pesees: { ecremeAvantMachine: {}, creme: {}, misDeCote: 0, ecremeMachine: {} }, hypotheses: {} }),
  });
  assert.deepEqual(refs(g.filtrer({ kiabi: ['oui'] })), ['K1']);
  assert.deepEqual(refs(g.filtrer({ kiabi: ['non'] })), ['K2', 'K3']);
  assert.equal(g.piece('K3')?.saisie.kiabi, false);
  g.appliquerSaisie('K2', { kiabi: true }, '2026-12-21T20:00:00+00:00');
  assert.deepEqual(refs(g.filtrer({ kiabi: ['oui'] })), ['K1', 'K2']);
});
