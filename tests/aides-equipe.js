// Aides aux tests de l'espace d'équipe : base Supabase simulée et connexion.
// Les données de test sont passées par chaque fichier ; aucune requête ne part vers la vraie base.

const SUPABASE = 'https://oxyinnnxapsvhavbuwef.supabase.co';
const COLONNES = ['ref', 'scanned', 'catalog', 'brand', 'sorting_reason', 'price_v0', 'condition_manuelle', 'etape',
  'plateformes', 'vendu_sur', 'chemin_photos', 'photo_url', 'titre', 'description', 'categorie_vinted', 'prix_publication', 'kiabi', 'modifie_le'];

/** Une ligne de `pieces` complète (colonnes absentes = null). @param {Record<string, unknown>} p */
const ligne = (p) => Object.fromEntries(COLONNES.map((c) => [c, p[c] ?? null]));

/**
 * Connecte la page à une base simulée contenant ces pièces. Renvoie la liste des modifications envoyées.
 * @param {import('@playwright/test').Page} page @param {Record<string, unknown>[]} pieces @param {{echec?: boolean, referentiel?: {pesees?: object, hypotheses?: object}}} [options]
 * `referentiel` remplace les pesées ou les hypothèses fictives.
 */
async function baseSimulee(page, pieces, options = {}) {
  const tables = {
    pieces: pieces.map(ligne),
    bales: [],
    // Référentiel minimal : de quoi afficher toutes les pages (pesées et hypothèses fictives).
    referentiel: [
      { cle: 'pesees', valeur: options.referentiel?.pesees ?? { ecremeAvantMachine: {}, creme: {}, misDeCote: 0, ecremeMachine: { Denim: 10 } } },
      { cle: 'hypotheses', valeur: options.referentiel?.hypotheses ?? { ventilationEcreme: {}, poidsMoyenKg: 0.3 } }],
  };
  /** @type {{ref: string, corps: Record<string, unknown>}[]} */
  const ecritures = [];
  await page.route(`${SUPABASE}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === '/auth/v1/token') {
      return route.fulfill({ json: { access_token: 'at', refresh_token: 'rt', expires_at: Date.now() / 1000 + 3600 } });
    }
    const table = url.pathname.replace('/rest/v1/', '');
    if (req.method() === 'PATCH') {
      // Une pièce (« ref=eq.X ») ou un lot (« ref=in.(X,Y) ») : une écriture notée par pièce.
      const filtre = String(url.searchParams.get('ref'));
      const refs = filtre.startsWith('in.(') ? filtre.slice(4, -1).split(',') : [filtre.replace(/^eq\./, '')];
      const corps = req.postDataJSON();
      for (const ref of refs) ecritures.push({ ref, corps });
      if (options.echec) return route.fulfill({ status: 500, json: { message: 'panne' } });
      const lignes = tables.pieces.filter((p) => refs.includes(String(p.ref)));
      for (const l of lignes) Object.assign(l, corps, { modifie_le: '2026-12-08T22:30:00+00:00' });
      return route.fulfill({ json: lignes });
    }
    const debut = Number(url.searchParams.get('offset'));
    return route.fulfill({ json: tables[table].slice(debut, debut + Number(url.searchParams.get('limit'))) });
  });
  return ecritures;
}

/** Ouvre l'espace sur cette page et se connecte. @param {import('@playwright/test').Page} page @param {string} chemin ex. « #/recherche » */
async function seConnecter(page, chemin) {
  await page.goto(`/equipe/${chemin}`);
  await page.getByLabel('Mot de passe').fill('secret');
  await page.getByRole('button', { name: 'Se connecter' }).click();
}

/**
 * Coche une valeur dans un groupe de cases à choix unique de la fiche (Condition manuelle, Étape, Vendu sur).
 * @param {import('@playwright/test').Locator} suivi @param {string} groupe @param {string} valeur
 */
async function choisir(suivi, groupe, valeur) {
  await suivi.getByRole('radiogroup', { name: groupe }).getByRole('radio', { name: valeur, exact: true }).check();
}

/** La case cochée d'un groupe à choix unique. @param {import('@playwright/test').Locator} suivi @param {string} groupe */
const choixCoche = (suivi, groupe) => suivi.getByRole('radiogroup', { name: groupe }).getByRole('radio', { checked: true });

module.exports = { baseSimulee, seConnecter, choisir, choixCoche };
