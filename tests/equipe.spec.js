// Espace d'équipe : parcours de saisie dans la fiche « Recherche vêtement ».
// La base Supabase est simulée (aucun appel à la vraie base) avec deux pièces.
const { test, expect } = require('@playwright/test');
const { baseSimulee: base, seConnecter, choisir, choixCoche } = require('./aides-equipe');

const vide = { condition_manuelle: null, etape: null, plateformes: null, vendu_sur: null, chemin_photos: null,
  titre: null, description: null, categorie_vinted: null, prix_publication: null, modifie_le: null };

const PIECES = [
  { ref: 'A20261126_100000', scanned: '2026-11-26 10:00:00', catalog: 'Women → Dresses', brand: 'Sézane', sorting_reason: 'x',
    price_v0: 25, ...vide, condition_manuelle: 'ok', etape: 'publié', plateformes: ['Vinted'], titre: 'Robe Sézane',
    prix_publication: 25, modifie_le: '2026-12-01T09:15:00+00:00' },
  { ref: 'A20261126_090000', scanned: '2026-11-26 09:00:00', catalog: 'Men → Shirts', brand: 'Celio', sorting_reason: 'x',
    price_v0: 6, ...vide },
];

/** @param {import('@playwright/test').Page} page @param {{echec?: boolean}} [options] */
const baseSimulee = (page, options) => base(page, PIECES, options);

/** Se connecte puis ouvre la fiche de la référence. @param {import('@playwright/test').Page} page @param {string} ref */
async function ouvrirFiche(page, ref) {
  await seConnecter(page, '#/recherche');
  await page.getByLabel('Référence').fill(ref);
  await page.getByLabel('Référence').press('Enter');
  return page.getByRole('region', { name: 'Suivi et publication' });
}

test.use({ timezoneId: 'Europe/Paris' });

test('la fiche montre la saisie existante et sa date de modification', async ({ page }) => {
  await baseSimulee(page);
  const suivi = await ouvrirFiche(page, 'A20261126_100000');
  await expect(choixCoche(suivi, 'Condition manuelle')).toHaveAccessibleName('ok');
  await expect(choixCoche(suivi, 'Étape')).toHaveAccessibleName('publié');
  await expect(choixCoche(suivi, 'Vendu sur')).toHaveAccessibleName('non renseigné');
  await expect(suivi.getByRole('group', { name: 'Plateformes' }).getByLabel('Vinted')).toBeChecked();
  await expect(suivi.getByRole('group', { name: 'Plateformes' }).getByLabel('Beebs')).not.toBeChecked();
  await expect(suivi.getByLabel('Titre')).toHaveValue('Robe Sézane');
  await expect(suivi.getByLabel('Prix publication (€)')).toHaveValue('25');
  await expect(suivi).toContainText('Dernière modification : 01/12/2026 10:15');
  await expect(suivi.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
});

test('une saisie enregistrée n’envoie que les changements et reste affichée', async ({ page }) => {
  const ecritures = await baseSimulee(page);
  const suivi = await ouvrirFiche(page, 'A20261126_090000');
  await expect(suivi).toContainText('Dernière modification : jamais modifiée');
  await choisir(suivi, 'Étape', 'brouillon');
  await suivi.getByRole('group', { name: 'Plateformes' }).getByLabel('Vinted').check();
  await suivi.getByLabel('Prix publication (€)').fill('12,5');
  await suivi.getByLabel('Chemin photos').fill('D:\\Valofrip\\photos\\A20261126_090000');
  await suivi.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(suivi.getByRole('status')).toHaveText('Enregistré');
  await expect(suivi).toContainText('Dernière modification : 08/12/2026 23:30');
  expect(ecritures).toEqual([{ ref: 'A20261126_090000', corps: {
    etape: 'brouillon', plateformes: ['Vinted'], chemin_photos: 'D:\\Valofrip\\photos\\A20261126_090000', prix_publication: 12.5,
  } }]);
  await expect(suivi.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();

  // Revenir sur la pièce plus tard : la saisie est là, sans recharger.
  await page.getByLabel('Référence').fill('A20261126_100000');
  await page.getByLabel('Référence').press('Enter');
  await page.getByLabel('Référence').fill('A20261126_090000');
  await page.getByLabel('Référence').press('Enter');
  await expect(choixCoche(suivi, 'Étape')).toHaveAccessibleName('brouillon');
  await expect(suivi.getByLabel('Prix publication (€)')).toHaveValue('12,5');

  // L'historique montre l'étape et la condition de chaque pièce consultée.
  const historique = page.getByRole('table').filter({ hasText: 'A20261126_100000' });
  await expect(historique.getByRole('row', { name: /A20261126_100000/ })).toContainText('publié');
  await expect(historique.getByRole('row', { name: /A20261126_100000/ })).toContainText('ok');
});

test('si la base échoue, un message s’affiche et la saisie est conservée', async ({ page }) => {
  await baseSimulee(page, { echec: true });
  const suivi = await ouvrirFiche(page, 'A20261126_090000');
  await suivi.getByLabel('Titre').fill('Chemise Celio');
  await suivi.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(suivi.getByRole('alert')).toContainText('Enregistrement impossible');
  await expect(suivi.getByLabel('Titre')).toHaveValue('Chemise Celio');
  await expect(suivi.getByRole('button', { name: 'Enregistrer' })).toBeEnabled();
});

test('une saisie incohérente est signalée et rien n’est envoyé', async ({ page }) => {
  const ecritures = await baseSimulee(page);
  const suivi = await ouvrirFiche(page, 'A20261126_090000');
  await choisir(suivi, 'Vendu sur', 'Vinted');
  await suivi.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(suivi.getByRole('alert')).toContainText('« Vendu sur » demande l’étape « vendu ».');
  expect(ecritures).toEqual([]);
});

test('changer de pièce avec des modifications non enregistrées demande de choisir', async ({ page }) => {
  const ecritures = await baseSimulee(page);
  const suivi = await ouvrirFiche(page, 'A20261126_090000');
  await suivi.getByLabel('Titre').fill('Chemise');
  await page.getByLabel('Référence').fill('A20261126_100000');
  await page.getByLabel('Référence').press('Enter');
  await expect(suivi.getByRole('alert')).toContainText('Modifications non enregistrées');
  await expect(suivi.getByLabel('Titre')).toHaveValue('Chemise');
  await suivi.getByRole('button', { name: 'Abandonner' }).click();
  await expect(page.getByRole('heading', { name: /Dresses/ })).toBeVisible();
  expect(ecritures).toEqual([]);
});

test('quitter la page avec des modifications non enregistrées demande de choisir', async ({ page }) => {
  await baseSimulee(page);
  const suivi = await ouvrirFiche(page, 'A20261126_090000');
  await suivi.getByLabel('Titre').fill('Chemise');
  await page.getByRole('link', { name: 'Contenu carton' }).click();
  await expect(suivi.getByRole('alert')).toContainText('Modifications non enregistrées');
  await expect(page).toHaveURL(/#\/recherche$/);
  await suivi.getByRole('button', { name: 'Abandonner' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Contenu carton');
});

test('la fiche : prix en 3e position, condition / étape / vendu sur en cases à choix unique, « non renseigné » vide le champ', async ({ page }) => {
  const ecritures = await baseSimulee(page);
  const suivi = await ouvrirFiche(page, 'A20261126_100000');
  const intitules = await suivi.locator('.sv-form > label, .sv-form > .sv-libelle').allInnerTexts();
  expect(intitules.slice(0, 4)).toEqual(['Condition manuelle', 'Étape', 'Prix publication (€)', 'Plateformes']);
  for (const groupe of ['Condition manuelle', 'Étape', 'Vendu sur']) {
    await expect(suivi.getByRole('radiogroup', { name: groupe }).getByRole('radio', { name: 'non renseigné' })).toBeVisible();
  }
  await expect(suivi.getByRole('combobox')).toHaveCount(0); // plus de menu déroulant

  await choisir(suivi, 'Condition manuelle', 'non renseigné');
  await choisir(suivi, 'Condition manuelle', 'à laver');
  await choisir(suivi, 'Étape', 'non renseigné');
  await suivi.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(suivi.getByRole('status')).toHaveText('Enregistré');
  expect(ecritures).toEqual([{ ref: 'A20261126_100000', corps: { condition_manuelle: 'à laver', etape: null } }]);
});
