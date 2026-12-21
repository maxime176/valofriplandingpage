// Espace d'équipe : un clic sur une photo l'ouvre dans une visionneuse, sans quitter la page.
// La base Supabase est simulée ; la photo est servie par le test.
const { test, expect } = require('@playwright/test');
const { baseSimulee, seConnecter } = require('./aides-equipe');

const PHOTO = 'https://photos.exemple.test/A20261126_100000.png';
const PIECES = [
  { ref: 'A20261126_100000', scanned: '2026-11-26 10:00:00', catalog: 'Women → Dresses', brand: 'Sézane', sorting_reason: 'x',
    price_v0: 25, photo_url: PHOTO },
];
// Image PNG de 1 × 1 pixel.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/** @param {import('@playwright/test').Page} page */
async function preparer(page) {
  await page.route(PHOTO, (route) => route.fulfill({ contentType: 'image/png', body: PNG }));
  await baseSimulee(page, PIECES);
}

test('Analyses : la vignette s’ouvre dans la visionneuse, on zoome, Échap ramène à la page', async ({ page, context }) => {
  await preparer(page);
  await seConnecter(page, '#/analyses');
  let nouvellesPages = 0;
  context.on('page', () => { nouvellesPages += 1; });
  const adresse = page.url();

  await page.getByRole('row', { name: /A20261126_100000/ }).getByRole('link', { name: /Agrandir la photo/ }).click();
  const visionneuse = page.getByRole('dialog', { name: 'Photo de A20261126_100000' });
  await expect(visionneuse).toBeVisible();
  await expect(visionneuse.getByRole('img')).toHaveAttribute('src', PHOTO);
  await expect(visionneuse.getByRole('status')).toHaveText('100 %');
  await visionneuse.getByRole('button', { name: 'Zoomer', exact: true }).click();
  await expect(visionneuse.getByRole('status')).not.toHaveText('100 %');
  await visionneuse.getByRole('button', { name: 'Taille ajustée' }).click();
  await expect(visionneuse.getByRole('status')).toHaveText('100 %');

  await page.keyboard.press('Escape');
  await expect(visionneuse).toBeHidden();
  expect(page.url()).toBe(adresse);
  expect(nouvellesPages).toBe(0);
  await expect(page.getByRole('heading', { name: 'Analyses' })).toBeVisible();
});

test('galerie et fiche : la photo s’ouvre aussi dans la visionneuse, fermée par son bouton', async ({ page }) => {
  await preparer(page);
  await seConnecter(page, '#/analyses');
  await page.getByRole('radio', { name: 'Galerie' }).click();
  await page.locator('.galerie').getByRole('link', { name: /Agrandir la photo/ }).click();
  const visionneuse = page.getByRole('dialog', { name: 'Photo de A20261126_100000' });
  await expect(visionneuse).toBeVisible();
  await visionneuse.getByRole('button', { name: 'Fermer' }).click();
  await expect(visionneuse).toBeHidden();

  await expect(page.locator('.galerie')).toBeVisible(); // on est resté sur la galerie

  await page.getByRole('link', { name: 'Recherche vêtement' }).click();
  await page.getByLabel('Référence').fill('A20261126_100000');
  await page.getByLabel('Référence').press('Enter');
  await page.getByRole('link', { name: 'Agrandir la photo', exact: true }).click();
  await expect(visionneuse).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Recherche vêtement' })).toBeVisible();
});
