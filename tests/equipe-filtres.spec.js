// Espace d'équipe : filtres sur le suivi, colonnes de la liste des pièces, export CSV de sauvegarde.
// La base Supabase est simulée (aucun appel à la vraie base) avec trois pièces.
const fs = require('fs');
const { test, expect } = require('@playwright/test');
const { baseSimulee, seConnecter } = require('./aides-equipe');

const PIECES = [
  { ref: 'A20261126_100000', scanned: '2026-11-26 10:00:00', catalog: 'Women → Dresses', brand: 'Sézane', sorting_reason: 'x',
    price_v0: 25, condition_manuelle: 'ok', etape: 'non publié' },
  { ref: 'A20261126_090000', scanned: '2026-11-26 09:00:00', catalog: 'Men → Shirts', brand: 'Celio', sorting_reason: 'x',
    price_v0: 6, condition_manuelle: 'ok', etape: 'publié', plateformes: ['Vinted', 'Beebs'] },
  { ref: 'A20261126_080000', scanned: '2026-11-26 08:00:00', catalog: 'Kids → Coats', brand: 'Okaïdi', sorting_reason: 'x',
    price_v0: 8 },
];

/** Coche une valeur dans un filtre à choix multiples de la barre. @param {import('@playwright/test').Page} page */
async function cocher(page, filtre, valeur) {
  const menu = page.locator('details.ms').filter({ has: page.getByText(filtre, { exact: true }) });
  await menu.locator('summary').click();
  // Le nom de la case est « valeur nombre » (ex. « non publié 1 ») : on ancre sur la valeur entière.
  await menu.getByRole('checkbox', { name: new RegExp(`^${valeur}\\s+\\d`) }).check();
  await menu.locator('summary').click();
}

test('« non publié » + « ok » donne les pièces prêtes à publier, avec leurs colonnes de suivi', async ({ page }) => {
  await baseSimulee(page, PIECES);
  await seConnecter(page, '#/analyses');
  await cocher(page, 'Étape', 'non publié');
  await cocher(page, 'Condition manuelle', 'ok');
  const tableau = page.getByRole('table');
  for (const colonne of ['Condition manuelle', 'Étape', 'Plateformes']) {
    await expect(tableau.getByRole('columnheader', { name: colonne, exact: true })).toBeVisible();
  }
  await expect(tableau.getByRole('row')).toHaveCount(2); // en-tête + une pièce
  await expect(tableau.getByRole('row', { name: /A20261126_100000/ })).toContainText('non publié');
});

test('le filtre Plateformes trouve une pièce publiée sur plusieurs plateformes', async ({ page }) => {
  await baseSimulee(page, PIECES);
  await seConnecter(page, '#/analyses');
  await page.getByRole('button', { name: /Plus de filtres/ }).click();
  await cocher(page, 'Plateformes', 'Beebs');
  const ligne = page.getByRole('table').getByRole('row', { name: /A20261126_090000/ });
  await expect(ligne).toContainText('Vinted, Beebs');
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(2);
});

test('l’export de sauvegarde contient toutes les pièces, même filtrées, avec leur saisie', async ({ page }) => {
  await baseSimulee(page, PIECES);
  await seConnecter(page, '#/analyses');
  await cocher(page, 'Étape', 'publié');
  const [telechargement] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exporter toutes les pièces (CSV)' }).click(),
  ]);
  expect(telechargement.suggestedFilename()).toMatch(/^pieces_sauvegarde_\d{4}-\d{2}-\d{2}\.csv$/);
  const contenu = fs.readFileSync(await telechargement.path(), 'utf8');
  expect(contenu.charCodeAt(0)).toBe(0xfeff); // BOM : Excel lit les accents
  const lignes = contenu.slice(1).split('\r\n');
  expect(lignes[0].split(';')).toEqual(expect.arrayContaining(['ref', 'etape', 'plateformes', 'modifie_le']));
  expect(lignes).toHaveLength(4); // en-tête + les 3 pièces
  expect(lignes.find((l) => l.startsWith('A20261126_090000'))).toContain('Vinted, Beebs');
});

test('après une saisie, les comptes du filtre se mettent à jour', async ({ page }) => {
  await baseSimulee(page, PIECES);
  await seConnecter(page, '#/recherche');
  await page.getByLabel('Référence').fill('A20261126_080000');
  await page.getByLabel('Référence').press('Enter');
  const suivi = page.getByRole('region', { name: 'Suivi et publication' });
  await suivi.getByLabel('Étape').selectOption('brouillon');
  await suivi.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(suivi.getByRole('status')).toHaveText('Enregistré');
  await page.getByRole('link', { name: 'Analyses' }).click();
  const menu = page.locator('details.ms').filter({ has: page.getByText('Étape', { exact: true }) });
  await menu.locator('summary').click();
  await expect(menu.getByRole('listitem').filter({ hasText: 'brouillon' })).toContainText('1');
});
