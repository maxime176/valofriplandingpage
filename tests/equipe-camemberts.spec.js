// Espace d'équipe : camemberts à côté des tableaux de répartition (La tonne, Analyses).
// La base Supabase est simulée (aucun appel à la vraie base) avec quatre pièces.
const { test, expect } = require('@playwright/test');
const { baseSimulee, seConnecter } = require('./aides-equipe');

const PIECES = [
  { ref: 'A1', scanned: '2026-11-26 10:00:00', catalog: 'Women → Dresses', brand: 'Sézane', sorting_reason: 'Premium', price_v0: 40 },
  { ref: 'A2', scanned: '2026-11-26 09:00:00', catalog: 'Women → Dresses', brand: 'Zara', sorting_reason: 'Premium', price_v0: 20 },
  { ref: 'A3', scanned: '2026-11-26 08:00:00', catalog: 'Men → Shirts', brand: 'Celio', sorting_reason: 'Crème Kilo', price_v0: 5 },
  { ref: 'A4', scanned: '2026-11-26 07:00:00', catalog: 'Kids → Coats', brand: 'Okaïdi', sorting_reason: 'Ecrémé', price_v0: 3 },
];

test('La tonne : un camembert de la répartition par catégorie, qui suit l’unité', async ({ page }) => {
  await baseSimulee(page, PIECES);
  await seConnecter(page, '#/tonne');
  const carte = page.locator('section.card').filter({ hasText: 'Répartition par catégorie' });
  const camembert = carte.getByRole('img', { name: /^Répartition par catégorie :/ });
  await expect(camembert).toHaveAttribute('aria-label', 'Répartition par catégorie : Premium 50 %, Bas de gamme 25 %, Écrémé 25 %');
  await page.getByRole('radio', { name: '€' }).click();
  await expect(camembert).toHaveAttribute('aria-label', /Premium 88,2 %/); // 60 € sur 68 €
});

test('Analyses : chaque tableau de répartition a son camembert, cohérent avec la colonne Total et les filtres', async ({ page }) => {
  await baseSimulee(page, PIECES);
  await seConnecter(page, '#/analyses');
  await page.getByRole('tab', { name: 'Types' }).click();
  const carte = page.locator('section.card').filter({ hasText: 'Types de vêtements' });
  const legende = carte.locator('.cam-legende');
  await expect(legende.getByRole('listitem')).toHaveCount(3);
  await expect(legende.getByRole('listitem').first()).toContainText('Femme › Dresses');
  await expect(legende.getByRole('listitem').first()).toContainText('2');
  await expect(legende.getByRole('listitem').first()).toContainText('50 %');

  // Le camembert suit le filtre Catégorie, comme le tableau.
  await page.locator('.fb-chips').getByRole('button', { name: 'Premium' }).click();
  await expect(legende.getByRole('listitem')).toHaveCount(1);
  await expect(legende.getByRole('listitem')).toContainText('100 %');
});

test('« Chaque matière citée » n’a pas de camembert (une pièce y compte plusieurs fois)', async ({ page }) => {
  await baseSimulee(page, PIECES);
  await seConnecter(page, '#/analyses');
  await page.getByRole('tab', { name: 'Matières' }).click();
  await expect(page.locator('section.card').filter({ hasText: 'Matière principale' }).first().locator('.camembert')).toHaveCount(1);
  await expect(page.locator('section.card').filter({ hasText: 'Chaque matière citée' }).locator('.camembert')).toHaveCount(0);
});
