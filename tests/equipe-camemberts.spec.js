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

test('La tonne : un camembert de la répartition par catégorie, en pièces par défaut', async ({ page }) => {
  await baseSimulee(page, PIECES);
  await seConnecter(page, '#/tonne');
  const carte = page.locator('section.card').filter({ hasText: 'Répartition par catégorie' });
  const camembert = carte.getByRole('img', { name: /^Répartition par catégorie :/ });
  await expect(camembert).toHaveAttribute('aria-label', 'Répartition par catégorie : Premium 50 %, Bas de gamme 25 %, Écrémé 25 %');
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

// --- Ticket 9 : sélecteur Pièces / kg et répartition hypothèse / scan / vente ---------------------

/** Pesées où le premium est lourd : 2 pièces pour 6 kg, contre 1 kg pour le bas de gamme et l'écrémé. */
const LOURD = {
  pesees: { ecremeAvantMachine: { Chaussures: 70 }, creme: { Premium: 6, 'Milieu de gamme': 0, 'Bas de gamme': 1 }, misDeCote: 0, ecremeMachine: { Denim: 1 } },
  hypotheses: { gisementKg: 1000, partEcremeAvantMachine: 0.1, partCremeDuVolumeATrier: 0.5, partEcremeMachineDuVolumeATrier: 0.5,
    repartitionCreme: { Premium: 0.2, 'Milieu de gamme': 0.3, 'Bas de gamme': 0.5 }, premiumCorrige: { kg: 60, pieces: 150 }, poidsMoyenKg: 0.5,
    ventilationEcreme: {}, seuilPremium: 15, seuilMilieu: 5, prixMoyenEnLigne: 20 },
};

test('le sélecteur Pièces / kg d’un camembert ne change que le camembert, survit aux filtres et suit l’unité globale', async ({ page }) => {
  await baseSimulee(page, PIECES, { referentiel: LOURD });
  await seConnecter(page, '#/tonne');
  const carte = page.locator('section.card').filter({ hasText: 'Répartition par catégorie' });
  const camembert = carte.getByRole('img', { name: /^Répartition par catégorie :/ });
  const choixCamembert = carte.getByRole('radiogroup', { name: 'Unité du camembert' });
  await expect(camembert).toHaveAttribute('aria-label', 'Répartition par catégorie : Premium 50 %, Bas de gamme 25 %, Écrémé 25 %');

  await choixCamembert.getByRole('radio', { name: 'kg' }).click();
  await expect(camembert).toHaveAttribute('aria-label', 'Répartition par catégorie : Premium 75 %, Bas de gamme 12,5 %, Écrémé 12,5 %');
  await expect(page.locator('#filterbar').getByRole('radio', { name: 'Pièces' })).toHaveAttribute('aria-checked', 'true');

  // Un filtre redessine la page : le camembert reste en kg.
  await page.locator('.fb-chips').getByRole('button', { name: 'Premium' }).click();
  await expect(choixCamembert.getByRole('radio', { name: 'kg' })).toHaveAttribute('aria-checked', 'true');

  // Changer l'unité globale remet le camembert sur cette unité (€ → Pièces).
  await page.locator('#filterbar').getByRole('radio', { name: '€' }).click();
  await expect(choixCamembert.getByRole('radio', { name: 'Pièces' })).toHaveAttribute('aria-checked', 'true');

  // Aller-retour de l'unité globale : le camembert reprend l'unité globale, pas son ancien choix.
  await page.locator('#filterbar').getByRole('radio', { name: 'kg' }).click();
  await choixCamembert.getByRole('radio', { name: 'Pièces' }).click();
  await page.locator('#filterbar').getByRole('radio', { name: '€' }).click();
  await page.locator('#filterbar').getByRole('radio', { name: 'kg' }).click();
  await expect(choixCamembert.getByRole('radio', { name: 'kg' })).toHaveAttribute('aria-checked', 'true');
});

test('Analyses : en kg, le camembert d’un tableau croisé montre des poids estimés', async ({ page }) => {
  await baseSimulee(page, PIECES, { referentiel: LOURD });
  await seConnecter(page, '#/analyses');
  await page.getByRole('tab', { name: 'Types' }).click();
  const carte = page.locator('section.card').filter({ hasText: 'Types de vêtements' });
  await carte.getByRole('radiogroup', { name: 'Unité du camembert' }).getByRole('radio', { name: 'kg' }).click();
  const premiere = carte.locator('.cam-legende').getByRole('listitem').first();
  await expect(premiere).toContainText('Femme › Dresses');
  await expect(premiere).toContainText('≈ 6 kg');
  await expect(premiere).toContainText('75 %');
});

test('Hypothèses vs réel : la tonne et la crème selon l’hypothèse, le scan et la vente', async ({ page }) => {
  await baseSimulee(page, PIECES, { referentiel: LOURD });
  await seConnecter(page, '#/hypotheses');
  const carte = page.locator('section.card').filter({ hasText: 'Répartition : hypothèse, scan, vente' });
  const source = carte.getByRole('radiogroup', { name: 'Source' });
  const creme = carte.getByRole('img', { name: /^La crème :/ });
  await expect(carte.getByRole('img', { name: /^Toute la tonne :/ })).toBeVisible();

  await expect(source.getByRole('radio', { name: 'Hypothèse' })).toHaveAttribute('aria-checked', 'true');
  await expect(creme).toHaveAttribute('aria-label', 'La crème : Premium 17,2 %, Milieu de gamme 31 %, Bas de gamme 51,7 %'); // 150, 270, 450 pièces

  await source.getByRole('radio', { name: 'Scan' }).click();
  await expect(source.getByRole('radio', { name: 'Scan' })).toBeFocused(); // le clavier ne perd pas sa place
  await expect(creme).toHaveAttribute('aria-label', 'La crème : Premium 66,7 %, Bas de gamme 33,3 %');

  await source.getByRole('radio', { name: 'Vente' }).click();
  await expect(carte).toContainText('Aucune pièce vendue pour l’instant');
  await expect(carte.locator('.camembert')).toHaveCount(0);
});

test('Hypothèses vs réel : une vente saisie dans une fiche apparaît dans la vue Vente', async ({ page }) => {
  await baseSimulee(page, PIECES, { referentiel: LOURD });
  await seConnecter(page, '#/recherche');
  await page.getByLabel('Référence').fill('A3');
  await page.getByLabel('Référence').press('Enter');
  const suivi = page.getByRole('region', { name: 'Suivi et publication' });
  await suivi.getByLabel('Étape').selectOption('vendu');
  await suivi.getByLabel('Vendu sur').selectOption('Vinted');
  await suivi.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(suivi.getByRole('status')).toHaveText('Enregistré');

  await page.getByRole('link', { name: 'Hypothèses vs réel' }).click();
  const carte = page.locator('section.card').filter({ hasText: 'Répartition : hypothèse, scan, vente' });
  await carte.getByRole('radiogroup', { name: 'Source' }).getByRole('radio', { name: 'Vente' }).click();
  await expect(carte.getByRole('img', { name: /^La crème :/ })).toHaveAttribute('aria-label', 'La crème : Bas de gamme 100 %');
});
