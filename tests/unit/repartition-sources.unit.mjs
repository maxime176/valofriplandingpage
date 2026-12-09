// Répartition de la tonne et de la crème selon l'hypothèse, le scan et la vente (equipe/src/repartition-sources.js).
// Lancer : npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGisement } from '../../equipe/src/core.js';
import { repartitionSources } from '../../equipe/src/repartition-sources.js';

const COLONNES = ['ref', 'scanned', 'sorting_reason', 'price_v0', 'etape'];

/**
 * Cinq pièces scannées pesant 1 kg chacune (pesées = pièces), dont une Premium vendue ; 70 kg écrémés avant machine.
 * Hypothèses : 1 000 kg, 10 % écrémé avant machine, puis moitié crème / moitié écrémé machine,
 * crème 20 / 30 / 50 % mais premium corrigé à 60 kg et 150 pièces, 0,5 kg par pièce.
 */
function gisement() {
  return createGisement({
    pieces: {
      columns: COLONNES,
      rows: [
        ['A1', '2026-11-26 10:00:00', 'Premium', 30, 'vendu'],
        ['A2', '2026-11-26 09:00:00', 'Premium', 20, 'publié'],
        ['M1', '2026-11-26 08:00:00', 'Crème Magasin', 8, null],
        ['B1', '2026-11-26 07:00:00', 'Crème Kilo', 3, null],
        ['E1', '2026-11-26 06:00:00', 'Ecrémé', 1, null],
      ],
    },
    bales: { columns: ['bale_serial', 'blower', 'bale', 'sealed_at', 'items', 'closed_by', 'scenario'], rows: [] },
    referentiel: /** @type {any} */ ({
      pesees: { ecremeAvantMachine: { Chaussures: 70 }, creme: { Premium: 2, 'Milieu de gamme': 1, 'Bas de gamme': 1 }, misDeCote: 0,
        ecremeMachine: { Denim: 1 } },
      hypotheses: { gisementKg: 1000, partEcremeAvantMachine: 0.1, partCremeDuVolumeATrier: 0.5, partEcremeMachineDuVolumeATrier: 0.5,
        repartitionCreme: { Premium: 0.2, 'Milieu de gamme': 0.3, 'Bas de gamme': 0.5 }, premiumCorrige: { kg: 60, pieces: 150 }, poidsMoyenKg: 0.5 },
    }),
  });
}

/** « libellé : pièces / kg », un ≈ devant une valeur estimée. @param {import('../../equipe/src/repartition-sources.js').PartSource[]} parts */
const lire = (parts) => parts.map((p) =>
  `${p.libelle} : ${p.estimePieces ? '≈' : ''}${Math.round(p.pieces * 100) / 100} p / ${p.estimeKg ? '≈' : ''}${Math.round(p.kg * 100) / 100} kg`);

test('hypothèse : les parts de l’Excel, premium corrigé, pièces au poids moyen de l’hypothèse', () => {
  assert.deepEqual(lire(repartitionSources(gisement()).tonne.hypothese), [
    'Écrémé avant machine : 200 p / 100 kg',
    'Premium : 150 p / 60 kg',
    'Milieu de gamme : 270 p / 135 kg',
    'Bas de gamme : 450 p / 225 kg',
    'Écrémé machine : 900 p / 450 kg',
  ]);
});

test('scan : pesées et pièces scannées ; l’écrémé avant machine, non scanné, est estimé au poids moyen du scanné', () => {
  assert.deepEqual(lire(repartitionSources(gisement()).tonne.scan), [
    'Écrémé avant machine : ≈70 p / 70 kg',
    'Premium : 2 p / 2 kg',
    'Milieu de gamme : 1 p / 1 kg',
    'Bas de gamme : 1 p / 1 kg',
    'Écrémé machine : 1 p / 1 kg',
  ]);
});

test('vente : les pièces à l’étape « vendu », kg estimés ; la crème reprend les trois catégories de crème', () => {
  const r = repartitionSources(gisement());
  assert.deepEqual(lire(r.tonne.vente), [
    'Écrémé avant machine : 0 p / 0 kg',
    'Premium : 1 p / ≈1 kg',
    'Milieu de gamme : 0 p / ≈0 kg',
    'Bas de gamme : 0 p / ≈0 kg',
    'Écrémé machine : 0 p / ≈0 kg',
  ]);
  assert.deepEqual(r.creme.scan.map((p) => p.libelle), ['Premium', 'Milieu de gamme', 'Bas de gamme']);
  assert.deepEqual(lire(r.creme.vente), lire(r.tonne.vente).slice(1, 4));
});

test('une vente enregistrée dans une fiche compte tout de suite', () => {
  const g = gisement();
  g.appliquerSaisie('B1', { etape: 'vendu' }, '2026-12-09T08:00:00+00:00');
  assert.equal(repartitionSources(g).creme.vente.find((p) => p.libelle === 'Bas de gamme')?.pieces, 1);
});

test('les pièces converties depuis des kg sont des nombres entiers', () => {
  const g = gisement();
  g.referentiel.hypotheses.poidsMoyenKg = 0.3; // 100 kg ÷ 0,3 = 333,3…
  const r = repartitionSources(g);
  for (const p of [...r.tonne.hypothese, ...r.tonne.scan]) assert.ok(Number.isInteger(p.pieces), `${p.libelle} : ${p.pieces}`);
});

test('sans pièce scannée, l’écrémé avant machine ne compte aucune pièce (pas d’infini)', () => {
  const g = createGisement({ pieces: { columns: COLONNES, rows: [] },
    bales: { columns: ['bale_serial', 'blower', 'bale', 'sealed_at', 'items', 'closed_by', 'scenario'], rows: [] },
    referentiel: gisement().referentiel });
  assert.equal(repartitionSources(g).tonne.scan[0].pieces, 0);
});
