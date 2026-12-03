// Test de fumée du site valofrip.fr.
// Un seul point de test : les pages telles qu'un navigateur les affiche.
// On vérifie ce qu'un visiteur voit et peut faire, jamais les classes CSS.
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');

const PAGES = ['/', '/mentions-legales.html', '/merci.html'];

// Termes retirés du site (règles éditoriales de la spec).
// Ce dépôt est public : on n'y écrit ni nom de personne ni nom de partenaire.
// Ces termes-là vont dans tests/termes-prives.local.json (non versionné),
// un tableau JSON de chaînes, vérifié s'il existe.
const TERMES_INTERDITS = [
  /Fibre à Fibre/,
  /\bNIR\b/,
  /garantie de qualité/,
  /Demi-gros/,
  /Service sur-mesure/,
  /vertueu/,
  /Redynamiser la filière/,
  /Tri haute précision/,
  /en formation/,
  /✓/,
  /(^|\s)0[123](\s|$)/m, // anciennes pastilles 01 / 02 / 03
];

const fichierPrive = path.join(__dirname, 'termes-prives.local.json');
const TERMES_PRIVES = fs.existsSync(fichierPrive) ? JSON.parse(fs.readFileSync(fichierPrive, 'utf8')) : [];

test.describe('Accueil', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test("l'accroche donne le chiffre de l'export et sa source", async ({ page }) => {
    const h1 = page.locator('h1');
    await expect(h1).toContainText('82 %');
    await expect(h1).toContainText('Nous voulons les trier ici');
    const source = page.getByRole('link', { name: /Opale/ });
    await expect(source).toHaveAttribute('href', /urbalyon\.org/);
  });

  test('les sections apparaissent dans l’ordre validé', async ({ page }) => {
    const ids = await page.locator('main > section[id]').evaluateAll((els) => els.map((e) => e.id));
    expect(ids).toEqual(['accroche', 'demarche', 'pour-qui', 'avancement', 'contact']);
  });

  test('chaque lien de navigation mène à une section existante', async ({ page }) => {
    const hrefs = await page.locator('header nav a').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
    expect(hrefs.length).toBeGreaterThanOrEqual(4);
    for (const href of hrefs) {
      await page.locator(`header nav a[href="${href}"]`).click();
      await expect(page).toHaveURL(new RegExp(`${href}$`));
      await expect(page.locator(`main > section${href}`)).toHaveCount(1);
    }
  });

  test("l'en-tête ne propose que « Nous contacter », plus « Connexion »", async ({ page }) => {
    const header = page.locator('header');
    await expect(header.getByRole('link', { name: 'Nous contacter' })).toHaveAttribute('href', '#contact');
    await expect(header.getByText('Connexion')).toHaveCount(0);
  });

  test('les critères de tri sont donnés en exemple', async ({ page }) => {
    const demarche = page.locator('#demarche');
    await expect(demarche).toContainText('400 critères');
    for (const critere of ['marque', 'taille', 'boulochage', 'taches', 'usure']) {
      await expect(demarche).toContainText(critere);
    }
  });

  test('les friperies sont présentées en premier', async ({ page }) => {
    const titres = await page.locator('#pour-qui h3').allInnerTexts();
    expect(titres[0]).toMatch(/Friperies/);
    expect(titres).toHaveLength(3);
  });

  test("l'avancement est daté et cite les soutiens et la raison d'être", async ({ page }) => {
    const avancement = page.locator('#avancement');
    await expect(avancement).toContainText('décembre 2026');
    await expect(avancement).toContainText('ADEME');
    await expect(avancement).toContainText('Refashion');
    await expect(avancement).toContainText('Révéler la valeur de chaque textile usagé');
  });

  test('« Déjà en vente » renvoie vers le profil Vinted', async ({ page }) => {
    const vinted = page.locator('#avancement').getByRole('link', { name: /Vinted/ });
    await expect(vinted).toHaveAttribute('href', 'https://www.vinted.fr/member/3136418841');
  });

  test.fixme('« Déjà en vente » renvoie vers le profil Beebs', async ({ page }) => {
    // En attente de l'adresse du profil Beebs.
    const beebs = page.locator('#avancement').getByRole('link', { name: /Beebs/ });
    await expect(beebs).toHaveAttribute('href', /beebs/);
  });

  test('le formulaire envoie vers Web3Forms, avec anti-robot et mention des données', async ({ page }) => {
    const form = page.locator('#contact form');
    await expect(form).toHaveAttribute('action', 'https://api.web3forms.com/submit');
    await expect(form).toHaveAttribute('method', /post/i);
    await expect(form.locator('input[name="access_key"]')).toHaveCount(1);
    await expect(form.locator('[name="botcheck"]')).toHaveCount(1);
    await expect(form.locator('input[name="redirect"]')).toHaveAttribute('value', /merci\.html$/);
    for (const name of ['name', 'email', 'message']) {
      await expect(form.locator(`[name="${name}"]`)).toHaveAttribute('required', '');
    }
    await expect(form.getByRole('link', { name: /confidentialité/i })).toHaveAttribute('href', /mentions-legales\.html/);
    await expect(page.locator('#contact')).toContainText('48 h ouvrées');
  });

  test('le titre et la description servent le référencement', async ({ page }) => {
    await expect(page).toHaveTitle(/Lyon/);
    const description = await page.locator('meta[name="description"]').getAttribute('content');
    expect(description).toMatch(/Villeurbanne/);
    await expect(page.locator('meta[property="og:title"]')).toHaveCount(1);
  });
});

test.describe('Toutes les pages', () => {
  for (const chemin of PAGES) {
    test(`${chemin} : pied de page légal et Espace équipe`, async ({ page }) => {
      await page.goto(chemin);
      const footer = page.locator('footer');
      await expect(footer).toContainText('SAS à mission');
      await expect(footer).toContainText('109 915 462');
      await expect(footer).toContainText('69440 Mornant');
      await expect(footer.getByRole('link', { name: 'Espace équipe' })).toHaveAttribute('href', 'https://valofrip.streamlit.app');
      await expect(footer.getByRole('link', { name: /Mentions légales/ })).toHaveAttribute('href', /mentions-legales\.html/);
      await expect(footer.getByRole('link', { name: 'contact@valofrip.fr' })).toHaveAttribute('href', 'mailto:contact@valofrip.fr');
    });

    test(`${chemin} : aucun terme retiré ni terme privé`, async ({ page }) => {
      await page.goto(chemin);
      const texte = await page.locator('body').innerText();
      for (const motif of TERMES_INTERDITS) {
        expect(texte, `terme interdit : ${motif}`).not.toMatch(motif);
      }
      const texteMin = texte.toLowerCase();
      for (const terme of TERMES_PRIVES) {
        expect(texteMin.includes(terme.toLowerCase()), 'terme privé présent sur la page').toBe(false);
      }
    });

    test(`${chemin} : aucune requête vers Tailwind en ligne ni Google Fonts`, async ({ page }) => {
      const externes = [];
      page.on('request', (req) => {
        const url = req.url();
        if (/cdn\.tailwindcss\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/.test(url)) externes.push(url);
      });
      await page.goto(chemin, { waitUntil: 'networkidle' });
      expect(externes).toEqual([]);
    });

    test(`${chemin} : pas de défilement horizontal sur mobile`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto(chemin);
      const deborde = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(deborde).toBe(false);
    });
  }
});

test.describe('Mentions légales', () => {
  test('éditeur, directeur de publication, hébergeur et données personnelles', async ({ page }) => {
    await page.goto('/mentions-legales.html');
    const main = page.locator('main');
    await expect(main).toContainText('Jean-Nicolas Carrelet');
    await expect(main).toContainText('GitHub, Inc.');
    await expect(main).toContainText('Web3Forms');
    await expect(main).toContainText('CNIL');
    await expect(main).toContainText('10 000 €');
  });
});
