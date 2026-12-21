// Espace d'équipe : filtres sur le suivi, colonnes de la liste des pièces, export CSV de sauvegarde.
// La base Supabase est simulée (aucun appel à la vraie base) avec trois pièces.
const fs = require('fs');
const { test, expect } = require('@playwright/test');
const { baseSimulee, seConnecter, choisir, choixCoche } = require('./aides-equipe');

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
  await choisir(suivi, 'Étape', 'brouillon');
  await suivi.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(suivi.getByRole('status')).toHaveText('Enregistré');
  await page.getByRole('link', { name: 'Analyses' }).click();
  const menu = page.locator('details.ms').filter({ has: page.getByText('Étape', { exact: true }) });
  await menu.locator('summary').click();
  await expect(menu.getByRole('listitem').filter({ hasText: 'brouillon' })).toContainText('1');
});

test('Analyses > Pièces : la référence ouvre la fiche de la pièce ; la fiche Trosort reste accessible', async ({ page }) => {
  await baseSimulee(page, PIECES);
  await seConnecter(page, '#/analyses');
  const ligne = page.getByRole('row', { name: /A20261126_090000/ });
  await expect(ligne.getByRole('link', { name: 'Fiche Trosort de A20261126_090000' }))
    .toHaveAttribute('href', 'https://app.trosort.com/validation/A20261126_090000');
  await ligne.getByRole('link', { name: 'A20261126_090000', exact: true }).click();

  await expect(page).toHaveURL(/#\/recherche$/); // l'adresse redevient celle de la page : recharger ne rouvre pas la fiche
  await expect(page.getByRole('heading', { name: 'Recherche vêtement' })).toBeVisible();
  await expect(page.locator('.bale-ref')).toContainText('Réf. A20261126_090000');
  const suivi = page.getByRole('region', { name: 'Suivi et publication' });
  await expect(choixCoche(suivi, 'Étape')).toHaveAccessibleName('publié');

  // Retour arrière : on retrouve la liste des pièces.
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Analyses' })).toBeVisible();
});

// --- Kiabi : case dans la fiche et dans Analyses > Pièces, filtre partout ---------------------------

test('la fiche a une case Kiabi, enregistrée avec le reste', async ({ page }) => {
  const ecritures = await baseSimulee(page, PIECES);
  await seConnecter(page, '#/recherche');
  await page.getByLabel('Référence').fill('A20261126_080000');
  await page.getByLabel('Référence').press('Enter');
  const suivi = page.getByRole('region', { name: 'Suivi et publication' });
  const kiabi = suivi.getByRole('checkbox', { name: 'Kiabi' });
  await expect(kiabi).not.toBeChecked();
  await kiabi.check();
  await suivi.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(suivi.getByRole('status')).toHaveText('Enregistré');
  expect(ecritures).toEqual([{ ref: 'A20261126_080000', corps: { kiabi: true } }]);
});

test('Analyses > Pièces : la case Kiabi s’enregistre aussitôt, et le filtre Kiabi la retrouve', async ({ page }) => {
  const ecritures = await baseSimulee(page, PIECES);
  await seConnecter(page, '#/analyses');
  const tableau = page.getByRole('table');
  await expect(tableau.getByRole('columnheader', { name: 'Kiabi', exact: true })).toBeVisible();
  const caseB = tableau.getByRole('checkbox', { name: 'Kiabi A20261126_090000' });
  await caseB.check();
  await expect(page.locator('#an-statut')).toHaveText('Kiabi enregistré pour A20261126_090000');
  expect(ecritures).toEqual([{ ref: 'A20261126_090000', corps: { kiabi: true } }]);

  await cocher(page, 'Kiabi', 'oui');
  await expect(tableau.getByRole('row')).toHaveCount(2); // en-tête + la pièce Kiabi
  await expect(tableau.getByRole('checkbox', { name: 'Kiabi A20261126_090000' })).toBeChecked();

  // Le filtre vaut aussi sur les autres pages.
  await page.getByRole('link', { name: 'La tonne', exact: true }).click();
  await expect(page.locator('#filterbar')).toContainText('1 pièce');
});

test('Analyses > Pièces : si l’enregistrement échoue, la case revient et un message s’affiche', async ({ page }) => {
  await baseSimulee(page, PIECES, { echec: true });
  await seConnecter(page, '#/analyses');
  const caseA = page.getByRole('table').getByRole('checkbox', { name: 'Kiabi A20261126_100000' });
  await caseA.check();
  await expect(page.locator('#an-statut')).toContainText('Enregistrement impossible');
  await expect(caseA).not.toBeChecked();
});

test('Analyses > Pièces, vue galerie : chaque pièce a sa case Kiabi, enregistrée aussitôt', async ({ page }) => {
  const ecritures = await baseSimulee(page, PIECES);
  await seConnecter(page, '#/analyses');
  await page.getByRole('radio', { name: 'Galerie' }).click();
  const galerie = page.locator('.galerie');
  await expect(galerie.getByRole('checkbox', { name: /^Kiabi / })).toHaveCount(3);
  await galerie.getByRole('checkbox', { name: 'Kiabi A20261126_100000' }).check();
  await expect(page.locator('#an-statut')).toHaveText('Kiabi enregistré pour A20261126_100000');
  expect(ecritures).toEqual([{ ref: 'A20261126_100000', corps: { kiabi: true } }]);
});

test('Analyses > Pièces : « Cocher Kiabi » s’applique à toutes les pièces filtrées, après confirmation', async ({ page }) => {
  const ecritures = await baseSimulee(page, PIECES);
  await seConnecter(page, '#/analyses');
  await cocher(page, 'Condition manuelle', 'ok'); // 2 pièces sur 3
  await page.getByRole('button', { name: 'Cocher Kiabi pour les 2 pièces', exact: true }).click();
  await expect(page.locator('#an-masse')).toContainText('Cocher Kiabi pour les 2 pièces filtrées ?');
  expect(ecritures).toEqual([]); // rien avant la confirmation
  await page.getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.locator('#an-statut')).toHaveText('Kiabi coché pour 2 pièces');
  expect(ecritures.map((e) => e.ref).sort()).toEqual(['A20261126_090000', 'A20261126_100000']);
  expect(ecritures.every((e) => e.corps.kiabi === true)).toBe(true);
  for (const ref of ['A20261126_090000', 'A20261126_100000']) {
    await expect(page.getByRole('table').getByRole('checkbox', { name: `Kiabi ${ref}` })).toBeChecked();
  }
  // Les comptes du filtre suivent : 2 pièces Kiabi.
  const menu = page.locator('details.ms').filter({ has: page.getByText('Kiabi', { exact: true }) });
  await menu.locator('summary').click();
  await expect(menu.getByRole('checkbox', { name: /^oui\s+2$/ })).toBeVisible();
});

test('« Décocher Kiabi » : annuler ne change rien ; seules les pièces à changer sont envoyées', async ({ page }) => {
  const pieces = PIECES.map((p, i) => ({ ...p, kiabi: i === 0 }));
  const ecritures = await baseSimulee(page, pieces);
  await seConnecter(page, '#/analyses');
  await page.getByRole('button', { name: 'Décocher Kiabi pour les 3 pièces', exact: true }).click();
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.locator('#an-masse')).toBeHidden();
  expect(ecritures).toEqual([]);
  await page.getByRole('button', { name: 'Décocher Kiabi pour les 3 pièces', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.locator('#an-statut')).toHaveText('Kiabi décoché pour 1 pièce');
  expect(ecritures).toEqual([{ ref: 'A20261126_100000', corps: { kiabi: false } }]);
});

test('les nombres d’un menu de filtre comptent les pièces filtrées, pas toute la base', async ({ page }) => {
  await baseSimulee(page, PIECES);
  await seConnecter(page, '#/analyses');
  const menuEtape = page.locator('details.ms').filter({ has: page.getByText('Étape', { exact: true }) });
  await menuEtape.locator('summary').click();
  await expect(menuEtape.getByRole('checkbox', { name: /^non renseigné\s+1$/ })).toBeVisible();
  await menuEtape.locator('summary').click();
  await cocher(page, 'Condition manuelle', 'ok'); // A20261126_100000 (non publié) et A20261126_090000 (publié)
  await menuEtape.locator('summary').click();
  await expect(menuEtape.getByRole('checkbox', { name: /^non renseigné\s+0$/ })).toBeVisible();
  await expect(menuEtape.getByRole('checkbox', { name: /^publié\s+1$/ })).toBeVisible();
});
