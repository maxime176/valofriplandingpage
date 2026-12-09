// Camemberts (equipe/src/camembert.js). Lancer : npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { camembert, partsCamembert } from '../../equipe/src/camembert.js';

const resume = (/** @type {{libelle: string, valeur: number, part: number}[]} */ ps) =>
  ps.map((p) => `${p.libelle}:${p.valeur}:${Math.round(p.part * 1000) / 10}`);

test('au-delà de 6 valeurs, les plus petites sont regroupées dans « Autres »', () => {
  const items = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((libelle, i) => ({ libelle, valeur: 80 - i * 10 }));
  // 80 70 60 50 40 | 30 20 10 → Autres 60 ; total 360
  assert.deepEqual(resume(partsCamembert(items)),
    ['A:80:22.2', 'B:70:19.4', 'C:60:16.7', 'D:50:13.9', 'E:40:11.1', 'Autres:60:16.7']);
});

test('jusqu’à 6 valeurs, pas de regroupement ; les valeurs nulles sont ignorées', () => {
  assert.deepEqual(resume(partsCamembert([{ libelle: 'Coton', valeur: 3 }, { libelle: 'Lin', valeur: 0 }, { libelle: 'Laine', valeur: 1 }])),
    ['Coton:3:75', 'Laine:1:25']);
});

test('le dessin : une part par valeur, légende avec valeur et pourcentage, libellé accessible', () => {
  const html = camembert([{ libelle: 'Coton', valeur: 3 }, { libelle: 'Laine <b>', valeur: 1 }], (v) => `${v} pièces`, 'Matière principale');
  assert.equal((html.match(/<path /g) ?? []).length, 2);
  assert.match(html, /role="img" aria-label="Matière principale : Coton 75 %, Laine &#60;b&#62; 25 %"/);
  assert.match(html, /<li[^>]*>.*Coton.*3 pièces.*75 %.*<\/li>/s);
  assert.doesNotMatch(html, /<b>/); // libellés échappés
});

test('une seule valeur : un cercle plein ; aucune valeur : rien', () => {
  const html = camembert([{ libelle: 'Premium', valeur: 12 }], String, 'Catégorie');
  assert.equal((html.match(/<circle /g) ?? []).length, 1);
  assert.equal((html.match(/<path /g) ?? []).length, 0);
  assert.equal(camembert([{ libelle: 'Vide', valeur: 0 }], String, 'Catégorie'), '');
});

test('une part écrasante reste dessinée (pas d’arc aux extrémités confondues)', () => {
  const html = camembert([{ libelle: 'Grand', valeur: 70000 }, { libelle: 'Petit', valeur: 1 }], String, 'Test');
  // La grande part est un cercle plein, la petite reste un secteur.
  assert.equal((html.match(/<circle /g) ?? []).length, 1);
  assert.equal((html.match(/<path /g) ?? []).length, 1);
});

test('une vraie valeur « Autres » garde sa couleur ; seul le regroupement est gris', () => {
  const html = camembert([{ libelle: 'Autres', valeur: 5 }, { libelle: 'Coton', valeur: 3 }], String, 'Matière');
  assert.doesNotMatch(html, /#B8C2CC/);
});

test('avec un ordre fixe, chaque catégorie garde sa couleur et sa place, même absente ou plus petite', () => {
  const ordre = ['Premium', 'Milieu de gamme', 'Bas de gamme'];
  /** @param {string} html @param {string} libelle */
  const couleurDe = (html, libelle) => html.match(new RegExp(`<path [^>]*fill="(#[0-9A-F]+)"><title>${libelle} :`))?.[1];
  const a = camembert([{ libelle: 'Premium', valeur: 1 }, { libelle: 'Milieu de gamme', valeur: 5 }, { libelle: 'Bas de gamme', valeur: 9 }],
    String, 'Scan', { ordre });
  const b = camembert([{ libelle: 'Premium', valeur: 0 }, { libelle: 'Milieu de gamme', valeur: 1 }, { libelle: 'Bas de gamme', valeur: 3 }],
    String, 'Vente', { ordre });
  assert.equal(couleurDe(a, 'Milieu de gamme'), couleurDe(b, 'Milieu de gamme'));
  assert.equal(couleurDe(a, 'Bas de gamme'), couleurDe(b, 'Bas de gamme'));
  assert.match(a, /aria-label="Scan : Premium 6,7 %, Milieu de gamme 33,3 %, Bas de gamme 60 %"/);
});

test('la valeur affichée peut dépendre de la part (≈ pour une valeur estimée)', () => {
  const html = camembert([{ libelle: 'Premium', valeur: 2, estime: true }, { libelle: 'Bas', valeur: 1 }],
    (v, item) => `${item.estime ? '≈ ' : ''}${v} kg`, 'Vente');
  assert.match(html, /<span class="cam-valeur">≈ 2 kg<\/span>/);
  assert.match(html, /<span class="cam-valeur">1 kg<\/span>/);
});

test('un libellé absent de l’ordre fixe est dessiné après les autres, avec une vraie couleur', () => {
  const html = camembert([{ libelle: 'Inconnu', valeur: 1 }, { libelle: 'Premium', valeur: 1 }], String, 'Test', { ordre: ['Premium'] });
  assert.doesNotMatch(html, /undefined/);
  assert.match(html, /aria-label="Test : Premium 50 %, Inconnu 50 %"/);
});

test('« Autres » regroupant des valeurs estimées est lui aussi estimé (≈)', () => {
  const items = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((libelle, i) => ({ libelle, valeur: 10 - i, estime: true }));
  const autres = partsCamembert(items).at(-1);
  assert.equal(autres?.libelle, 'Autres');
  assert.equal(autres?.estime, true);
});
